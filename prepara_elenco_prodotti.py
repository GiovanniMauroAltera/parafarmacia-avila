# Prepara l'elenco dei prodotti già pronto per l'app della parafarmacia.
#
# Scarica due file pubblici e ufficiali:
#   1) AIFA - Anagrafica dei farmaci (confezioni_fornitura.csv), licenza CC BY 4.0
#   2) Ministero della Salute - Dispositivi medici (zip con un CSV), licenza IODL 2.0
# Poi tiene solo quello che una parafarmacia può vendere e scrive tre file in prodotti/:
#   farmaci.json, dispositivi.json, info.json
#
# Uso:
#   python prepara_elenco_prodotti.py --cartella-download <cartella>
#
# I file scaricati vanno nella cartella indicata (mai nel repo). Se ci sono già, li riusa.
# I file JSON vengono scritti SOLO se tutti i controlli sono andati bene:
# se la fonte cambia formato, lo script si ferma con un errore e i file vecchi restano.
#
# Solo libreria standard di Python 3.

import argparse
import csv
import datetime
import html
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import zipfile


# ---------------------------------------------------------------------------
# Indirizzi delle fonti
# ---------------------------------------------------------------------------
INDIRIZZO_FARMACI = "https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv"
PAGINA_DISPOSITIVI = "https://www.dati.salute.gov.it/it/dataset/dispositivi-medici/"
NOME_FILE_FARMACI = "confezioni_fornitura.csv"

# Nome con cui lo script si presenta ai siti (generico, senza dati personali)
PROGRAMMA = "Mozilla/5.0 (compatible; elenco-prodotti-parafarmacia/1.0)"

# Cartella dove scrivere i JSON: prodotti/ accanto a questo script
CARTELLA_SCRIPT = os.path.dirname(os.path.abspath(__file__))
CARTELLA_PRODOTTI = os.path.join(CARTELLA_SCRIPT, "prodotti")

# Controlli minimi: se i numeri sono più bassi, la fonte è cambiata e ci fermiamo
MINIMO_RIGHE_FARMACI = 100000
MINIMO_FARMACI_TENUTI = 3000
MINIMO_RIGHE_DISPOSITIVI = 1000000
MINIMO_DISPOSITIVI_TENUTI = 15000
OBIETTIVO_BYTE = 3 * 1024 * 1024      # oltre questo, solo un avviso
MASSIMO_BYTE = 5 * 1024 * 1024        # oltre questo, qualcosa non va: errore

# ---------------------------------------------------------------------------
# Farmaci: le due forniture "senza ricetta" che si tengono
# (controllate sul file vero il 19/12/2026: sono le uniche due "non soggetti")
# ---------------------------------------------------------------------------
FORNITURA_OTC = "Medicinali non soggetti a prescrizione medica, da banco."
FORNITURA_SOP = "Medicinali non soggetti a prescrizione medica ma non da banco"

COLONNE_FARMACI = [
    "CODICE_AIC", "COD_FARMACO", "DENOMINAZIONE", "DESCRIZIONE", "RAGIONE_SOCIALE",
    "STATO_AMMINISTRATIVO", "TIPO_PROCEDURA", "FORMA", "PA_ASSOCIATI", "FORNITURA",
]

COLONNE_DISPOSITIVI = [
    "progressivo_dm_ass", "data_fine_validita", "fabbricante_assemblatore",
    "denominazione_commerciale", "classificazione_cnd", "data_fine_commercio",
]

# ---------------------------------------------------------------------------
# Dispositivi medici: famiglie CND che si vendono al banco in una parafarmacia.
# Ogni riga è [inizio del codice CND, nome breve della famiglia].
# Un dispositivo si tiene se il suo codice CND INIZIA con uno di questi.
# I numeri nei commenti sono i dispositivi in commercio (nome + fabbricante diversi)
# nel file del 14/12/2026.
#
# Escluse di proposito (per restare sotto i 3 MB e perché sono roba da ospedale):
#   - M030405 calze e gambaletti compressivi: 17.000 righe, quasi tutte taglie e colori
#     dello stesso prodotto; da sole peserebbero più di 1 MB. Per coerenza anche le bende
#     compressive (M030401, 1.000 righe)
#   - Q021003 occhiali premontati (11.000, i nomi sono codici di modello)
#   - V9099 "dispositivi vari - altri" (7.000, mescolati con roba da ospedale)
#   - Q0299 oftalmologia - altri (4.000, quasi tutto strumentario chirurgico)
#   - T01 guanti e T02 mascherine e camici (registrati quasi tutti per gli ospedali)
#   - per lo stesso motivo: aghi ipodermici (A01010101), medicazioni avanzate in poliuretano
#     (M04040601), sfigmomanometri a lancetta da medico (C9006), accessori aerosol da reparto
#     (R03010380, R03010399), ampolle per nebulizzatori (R060101), elettrostimolatori (Z120601)
#     e ausili vari per la cura della persona (Y0999)
#   - saturimetri (Z1203020408), accessori per nebulizzazione e umidificazione (R0680) e
#     collari cervicali (Y060312): mescolati con monitor, CPAP e collari da pronto soccorso
#   - apparecchiature (Z), impiantabili (J, P), strumentario chirurgico (K, L),
#     diagnostica di laboratorio (W tranne i test rapidi da banco), dialisi, ecc.
# ---------------------------------------------------------------------------
FAMIGLIE = [
    # Cotone, garze e bende
    ["M010101", "cotone idrofilo"],                       # 277
    ["M010103", "tamponi di ovatta"],                     # 55
    ["M0201010101", "garze"],                             # garze tagliate sterili
    ["M0201010102", "garze"],                             # garze tagliate non sterili
    ["M0201020101", "garze"],                             # garze piegate sterili
    ["M0201020102", "garze"],                             # garze piegate non sterili
    ["M020106", "garze"],                                 # garze in pezze
    ["M020107", "garze"],                                 # garze in rulli
    ["M020199", "garze"],                                 # garze - altre
    ["M0202010101", "garze in TNT"],
    ["M0202010102", "garze in TNT"],
    ["M020302", "garze medicate"],                        # paraffinate e con antisettico
    ["M020399", "garze medicate"],
    ["M030101", "bende di garza"],
    ["M030102", "bende"],
    ["M0302", "bende all'ossido di zinco"],
    ["M030301", "bende elastiche"],                       # 1.209
    ["M030402", "bende elastiche"],
    ["M030403", "tape"],
    # Medicazioni e cerotti
    ["M040101", "medicazioni adesive"],
    ["M040199", "medicazioni"],
    ["M040301", "compresse oculari"],
    ["M040303", "cerotti oculari"],
    ["M040305", "medicazioni per gli occhi"],
    ["M040403", "medicazioni idrocolloidi"],
    ["M040407", "medicazioni al silicone"],
    ["M040412", "medicazioni antisettiche"],
    ["M040415", "medicazioni"],
    ["M040499", "medicazioni per ferite"],                # 1.100
    ["M0410", "prodotti per le unghie"],
    ["M0412", "verruche e calli"],
    ["M0499", "medicazioni"],
    ["M0501", "cerotti"],                                 # rocchetti e cerottini
    ["M0502", "cerotti"],
    ["M0599", "cerotti"],                                 # 1.187
    ["M9001", "ghiaccio e caldo"],                        # borse del ghiaccio, ghiaccio istantaneo
    ["M9002", "creme e gel protettivi"],
    ["M9003", "per togliere i cerotti"],
    ["M9099", "medicazioni"],
    # Siringhe, aghi e pungidito
    ["A01010102", "aghi per penna"],
    ["A0201020101", "siringhe"],
    ["A0201020102", "siringhe"],
    ["A02010203", "siringhe"],
    ["A020106", "siringhe da insulina"],
    ["V0104", "lancette pungidito"],
    ["V9009", "penne pungidito"],
    # Test di autodiagnosi e misuratori
    ["W0102160302", "test di gravidanza"],
    ["W0102160304", "test di ovulazione"],
    ["W0102160301", "test della menopausa"],
    ["W0102160399", "test di fertilità"],
    ["W0102160202", "test della prostata (PSA)"],
    ["W0102160203", "test del sangue occulto"],
    ["W0101060101", "strisce per la glicemia"],
    ["W0201060102", "misuratori della glicemia"],
    ["W0103020801", "test della coagulazione (INR)"],
    ["V030101", "termometri"],                            # 1.078
    ["Z1203020501", "misuratori di pressione"],
    # Aerosol, naso, gola, orecchie, occhi, bocca
    ["Z12159002", "aerosol"],
    ["R03010301", "aerosol: maschere"],
    ["R03010302", "aerosol: distanziatori"],
    ["R03010303", "aerosol: tubi"],
    ["R03010304", "aerosol: kit"],
    ["R030180", "aerosol: maschere e accessori"],
    ["R0699", "lavaggi nasali"],
    ["R9009", "inalatori"],
    ["Q030103", "lavaggi nasali"],
    ["Q030199", "spray e prodotti per il naso"],          # 1.104
    ["Q03010299", "russamento"],
    ["Q0399", "naso e gola"],
    ["Q03040201", "orecchie"],
    ["Q03040299", "orecchie"],
    ["Q02030204", "soluzioni per lenti a contatto"],      # 1.162
    ["Q02030206", "gocce e gel per gli occhi"],
    ["Q019007", "bocca"],
    ["Q019008", "denti sensibili"],
    # Stomaco e intestino, prodotti vari da banco
    ["G04", "stomaco e intestino"],
    ["G05", "stomaco e intestino"],
    ["V9017", "preparati da bere o masticare"],
    ["V9002", "enteroclismi"],
    ["V9005", "perette"],
    ["V9010", "pidocchi e parassiti"],
    # Incontinenza, donna, preservativi, neonati
    ["T0401", "incontinenza"],                            # 4.652 pannoloni e traverse
    ["T0499", "incontinenza"],
    ["U070201", "incontinenza"],
    ["U0803", "prodotti vaginali"],
    ["U0899", "ginecologia"],
    ["U110101", "preservativi"],
    ["U110203", "preservativi"],
    ["U9001", "preservativi"],
    ["U1003", "allattamento"],
    ["Z12080303", "tiralatte"],
    ["V0203", "biberon e tettarelle"],
    ["V028002", "neonati"],
    ["V0299", "neonati"],
    # Ortopedia leggera e ausili semplici
    ["Y060308", "fasce e corsetti per la schiena"],
    ["Y060309", "fasce e corsetti per la schiena"],
    ["Y060399", "fasce e corsetti per la schiena"],
    ["Y060403", "fasce addominali"],
    ["Y060406", "cinti per ernia"],
    ["Y060499", "fasce addominali"],
    ["Y0312", "ventriere e cinti erniari"],
    ["Y060603", "tutori per le dita"],
    ["Y060609", "polsiere"],
    ["Y060612", "tutori per polso e mano"],
    ["Y060613", "tutori per polso e mano"],
    ["Y060615", "gomitiere"],
    ["Y060621", "tutori per la spalla"],
    ["Y060699", "tutori per il braccio"],
    ["Y061203", "plantari e piede"],                      # 1.387
    ["Y061206", "cavigliere"],                           # tranne Y06120602 (vedi sotto)
    ["Y061209", "ginocchiere"],                           # 1.172
    ["Y1203", "bastoni e stampelle"],
]

# Codici CND da NON tenere anche se iniziano come una famiglia scelta
ESCLUSI = [
    "Y06120602",   # ortesi caviglia-piede "a ritorno di energia": su misura, non da banco
]

# Parole italiane brevi da scrivere in minuscolo nei nomi ("Garza DI cotone" -> "Garza di cotone")
PAROLE_PICCOLE = [
    "A", "AD", "AI", "AL", "ALLA", "ALLE", "ALLO", "CON", "DA", "DAL", "DALLA", "DEI", "DEL",
    "DELLA", "DELLE", "DELLO", "DI", "E", "ED", "GLI", "IL", "IN", "LA", "LE", "LO", "NEL",
    "NELLA", "O", "PER", "SU", "SUL", "SULLA", "TRA", "UN", "UNA", "UNO",
]
# Parole brevi (meno di 4 lettere) che sono parole vere e non sigle
PAROLE_CORTE_VERE = ["GEL", "MAL", "OLIO", "NET", "SOL", "BIO", "ZOO", "TOP", "MIX", "DUO"]
# Sigle di 4 lettere o più che restano maiuscole
SIGLE_LUNGHE = ["TENS", "NACL", "SARS", "AIDS", "HIV", "FFP", "GMBH", "BPCO", "LDPE", "HDPE", "PVDC"]

# Nella confezione dei farmaci restano maiuscole queste sigle (materiali e diluizioni)
SIGLE_CONFEZIONE = [
    "PVC", "PE", "PP", "PET", "HDPE", "LDPE", "PVDC", "OPA", "PS", "PCTFE", "COC", "PA",
    "UI", "U.I.", "CH", "DH", "LM", "MK", "K", "SPF", "AL",
]
# Unità di misura da scrivere in minuscolo quando sono attaccate ai numeri ("500MG" -> "500mg")
UNITA_MISURA = ["MG", "ML", "G", "MCG", "KG", "L", "CM", "MM", "M", "GR", "DL", "CL", "MMOL"]

LETTERE = "A-Za-zÀ-ÖØ-öø-ÿ"
VOCALI = "AEIOUYÀÁÂÄÈÉÊËÌÍÎÏÒÓÔÖÙÚÛÜ"


# ---------------------------------------------------------------------------
# Scaricamento dei file
# ---------------------------------------------------------------------------
def scarica_con_curl(indirizzo, percorso):
    # Riserva: alcuni siti chiudono la connessione a Python ma non a curl
    # (curl c'è sia su Windows 10/11 sia su GitHub Actions).
    comando = ["curl", "--silent", "--show-error", "--location", "--fail", "--retry", "3",
               "--max-time", "900", "--user-agent", PROGRAMMA, "--output", percorso, indirizzo]
    risultato = subprocess.run(comando)
    if risultato.returncode != 0:
        raise OSError("anche curl non riesce a scaricare " + indirizzo)


def leggi_pagina(indirizzo, cartella):
    try:
        richiesta = urllib.request.Request(indirizzo, headers={"User-Agent": PROGRAMMA})
        risposta = urllib.request.urlopen(richiesta, timeout=60)
        dati = risposta.read()
        risposta.close()
    except OSError as errore:
        print("Python non riesce a leggere la pagina (" + str(errore) + "), provo con curl")
        temporaneo = os.path.join(cartella, "pagina_dispositivi.html")
        scarica_con_curl(indirizzo, temporaneo)
        file_pagina = open(temporaneo, "rb")
        dati = file_pagina.read()
        file_pagina.close()
        os.remove(temporaneo)
    return dati.decode("utf-8", errors="replace")


def scarica_file(indirizzo, percorso):
    # Scarica in un file temporaneo e lo rinomina solo alla fine,
    # così un download interrotto non lascia un file a metà.
    temporaneo = percorso + ".parziale"
    tentativi = 3
    for tentativo in range(1, tentativi + 1):
        try:
            print("Scarico " + indirizzo + " (tentativo " + str(tentativo) + ")")
            richiesta = urllib.request.Request(indirizzo, headers={"User-Agent": PROGRAMMA})
            risposta = urllib.request.urlopen(richiesta, timeout=120)
            file_uscita = open(temporaneo, "wb")
            scaricati = 0
            while True:
                pezzo = risposta.read(1024 * 1024)
                if not pezzo:
                    break
                file_uscita.write(pezzo)
                scaricati = scaricati + len(pezzo)
            file_uscita.close()
            risposta.close()
            os.replace(temporaneo, percorso)
            print("  scaricati " + str(round(scaricati / 1024 / 1024, 1)) + " MB")
            return
        except OSError as errore:
            print("  errore: " + str(errore))
            if os.path.exists(temporaneo):
                os.remove(temporaneo)
            if tentativo == tentativi:
                print("  provo con curl")
                scarica_con_curl(indirizzo, temporaneo)
                os.replace(temporaneo, percorso)
                return
            time.sleep(10)


def prepara_file_farmaci(cartella):
    percorso = os.path.join(cartella, NOME_FILE_FARMACI)
    if os.path.exists(percorso):
        eta_giorni = (time.time() - os.path.getmtime(percorso)) / 86400
        if eta_giorni < 7:
            print("Riuso il file dei farmaci già scaricato: " + percorso)
            return percorso
    scarica_file(INDIRIZZO_FARMACI, percorso)
    return percorso


def trova_link_dispositivi(cartella):
    # Il nome del file cambia ogni settimana (DISPO_RDM_1_<data>_csv.zip):
    # lo cerchiamo nella pagina del dataset e prendiamo quello con la data più recente.
    pagina = leggi_pagina(PAGINA_DISPOSITIVI, cartella)
    trovati = re.findall(r'href="([^"]*DISPO_RDM_1_(\d{8})_csv\.zip)"', pagina)
    migliore = None
    data_migliore = ""
    for trovato in trovati:
        if trovato[1] > data_migliore:
            data_migliore = trovato[1]
            migliore = trovato[0]
    if migliore is None:
        raise RuntimeError("Nella pagina dei dispositivi medici non trovo il file CSV zip: la pagina è cambiata?")
    indirizzo = urllib.parse.urljoin(PAGINA_DISPOSITIVI, migliore)
    # Per sicurezza accetto solo un file del sito del Ministero, in https,
    # con il nome che ci aspettiamo (niente percorsi strani come ..\ o /)
    parti = urllib.parse.urlparse(indirizzo)
    nome = parti.path.split("/")[-1]
    if parti.scheme != "https" or parti.netloc != "www.dati.salute.gov.it":
        raise RuntimeError("Il link dei dispositivi medici non è del sito del Ministero: " + indirizzo)
    if not re.match(r"^DISPO_RDM_1_\d{8}_csv\.zip$", nome):
        raise RuntimeError("Il nome del file dei dispositivi medici non è quello atteso: " + nome)
    return indirizzo


def prepara_file_dispositivi(cartella):
    try:
        indirizzo = trova_link_dispositivi(cartella)
    except OSError as errore:
        # Senza internet: se c'è già uno zip scaricato, usiamo il più recente
        print("Non riesco a leggere la pagina dei dispositivi: " + str(errore))
        vecchi = []
        for nome in os.listdir(cartella):
            if re.match(r"DISPO_RDM_1_\d{8}_csv\.zip$", nome):
                vecchi.append(nome)
        if len(vecchi) == 0:
            raise
        vecchi.sort()
        percorso = os.path.join(cartella, vecchi[len(vecchi) - 1])
        print("Uso il file già scaricato: " + percorso)
        return percorso
    nome_file = indirizzo.split("/")[-1]
    percorso = os.path.join(cartella, nome_file)
    if os.path.exists(percorso):
        print("Riuso il file dei dispositivi già scaricato: " + percorso)
        return percorso
    scarica_file(indirizzo, percorso)
    return percorso


# ---------------------------------------------------------------------------
# Pulizia del testo
# ---------------------------------------------------------------------------
def pulisci_testo(testo):
    # Toglie i caratteri strani e gli spazi doppi, senza cambiare le parole.
    testo = html.unescape(testo)
    risultato = ""
    for carattere in testo:
        codice = ord(carattere)
        if codice >= 0x80 and codice <= 0x9F:
            # Caratteri di Windows finiti nel file per sbaglio (per esempio l'apostrofo curvo)
            try:
                carattere = bytes([codice]).decode("cp1252")
            except UnicodeDecodeError:
                carattere = ""
        if carattere == "\u2018" or carattere == "\u2019":
            carattere = "'"
        elif carattere == "\u201c" or carattere == "\u201d":
            carattere = '"'
        elif carattere == "\u2013" or carattere == "\u2014":
            carattere = "-"
        elif carattere == "\ufffd" or carattere == "\u00bf":
            # Lettera persa nella fonte (per esempio una À): non la indoviniamo, la togliamo
            carattere = ""
        elif codice < 32:
            carattere = " "
        risultato = risultato + carattere
    parti = risultato.split()
    return " ".join(parti)


def ha_vocale(parola):
    for lettera in parola:
        if lettera in VOCALI:
            return True
    return False


def sistema_pezzo_nome(pezzo, prima_parola):
    # pezzo: una sequenza di sole lettere
    if pezzo != pezzo.upper():
        return pezzo                      # ha già maiuscole e minuscole: non lo tocchiamo
    if pezzo in PAROLE_PICCOLE and not prima_parola:
        return pezzo.lower()
    if pezzo in SIGLE_LUNGHE:
        return pezzo
    if pezzo in PAROLE_CORTE_VERE:
        return pezzo[0] + pezzo[1:].lower()
    if len(pezzo) >= 4 and ha_vocale(pezzo):
        return pezzo[0] + pezzo[1:].lower()
    return pezzo                          # sigla corta (BD, DOC, EG, C...): resta com'è


def nome_leggibile(testo):
    # "TACHIPIRINA" -> "Tachipirina", "GARZA DI COTONE" -> "Garza di cotone".
    # Si cambiano solo le parole fatte di sole lettere maiuscole: le sigle corte
    # (BD, EG, DOC, C...) e le parole con numeri (SF093, B12) restano uguali.
    parole = testo.split(" ")
    risultato = []
    for numero in range(len(parole)):
        parola = parole[numero]
        pezzi = re.split("([" + LETTERE + "]+)", parola)
        nuova = ""
        for pezzo in pezzi:
            if pezzo == "":
                continue
            if re.match("[" + LETTERE + "]+$", pezzo):
                nuova = nuova + sistema_pezzo_nome(pezzo, numero == 0)
            else:
                nuova = nuova + pezzo
        risultato.append(nuova)
    return " ".join(risultato)


def sistema_parola_confezione(parola):
    if parola in SIGLE_CONFEZIONE:
        return parola
    if "/" in parola:
        # "PVC/AL": se tutte le parti sono sigle di materiali, resta maiuscolo
        tutte_sigle = True
        for parte in parola.split("/"):
            if parte not in SIGLE_CONFEZIONE:
                tutte_sigle = False
        if tutte_sigle:
            return parola
    if re.search("[0-9]", parola):
        # "500MG" -> "500mg", "MILIARDI/5" -> "miliardi/5", ma "5CH" resta "5CH"
        pezzi = re.split("([" + LETTERE + "]+)", parola)
        nuova = ""
        for pezzo in pezzi:
            if pezzo in UNITA_MISURA or len(pezzo) >= 4:
                nuova = nuova + pezzo.lower()
            else:
                nuova = nuova + pezzo
        return nuova
    return parola.lower()


def togli_virgolette_perse(testo):
    # In circa 2.000 confezioni AIFA le virgolette « » sono diventate "?":
    # "?500 MG SUPPOSTE? 20 SUPPOSTE". Togliamo i due "?" (non aggiungiamo niente).
    if testo.startswith("?"):
        chiusura = testo.find("?", 1)
        if chiusura > 0:
            testo = testo[1:chiusura] + testo[chiusura + 1:]
            testo = " ".join(testo.split())
    return testo


def confezione_leggibile(testo):
    # "500 MG COMPRESSE 20 COMPRESSE IN BLISTER PVC/AL" -> "500 mg compresse 20 compresse in blister PVC/AL"
    testo = togli_virgolette_perse(testo)
    parole = testo.split(" ")
    risultato = []
    for parola in parole:
        risultato.append(sistema_parola_confezione(parola))
    return " ".join(risultato)


def chiave_ordinamento(testo):
    # Per mettere in ordine alfabetico senza badare a maiuscole e accenti
    testo = testo.lower()
    sostituzioni = [["à", "a"], ["á", "a"], ["è", "e"], ["é", "e"], ["ì", "i"], ["í", "i"],
                    ["ò", "o"], ["ó", "o"], ["ù", "u"], ["ú", "u"]]
    for coppia in sostituzioni:
        testo = testo.replace(coppia[0], coppia[1])
    return testo


def posizioni_colonne(intestazione, colonne, nome_fonte):
    posizioni = {}
    pulita = []
    for nome in intestazione:
        pulita.append(nome.strip().lstrip("\ufeff"))
    for colonna in colonne:
        if colonna not in pulita:
            raise RuntimeError("Nel file " + nome_fonte + " manca la colonna " + colonna + ": la fonte è cambiata")
        posizioni[colonna] = pulita.index(colonna)
    return posizioni


# ---------------------------------------------------------------------------
# Farmaci (AIFA)
# ---------------------------------------------------------------------------
def leggi_farmaci(percorso):
    conteggi = {"lette": 0, "scartate_righe_rotte": 0, "OTC": 0, "SOP": 0, "omeopatici": 0}
    altre_non_soggette = {}
    file_csv = open(percorso, encoding="utf-8-sig", errors="replace", newline="")
    lettore = csv.reader(file_csv, delimiter=";", quotechar='"')
    intestazione = None
    tenute = []
    for riga in lettore:
        if intestazione is None:
            intestazione = riga
            pos = posizioni_colonne(intestazione, COLONNE_FARMACI, "dei farmaci")
            continue
        conteggi["lette"] = conteggi["lette"] + 1
        if len(riga) < len(intestazione):
            conteggi["scartate_righe_rotte"] = conteggi["scartate_righe_rotte"] + 1
            continue
        fornitura = riga[pos["FORNITURA"]].strip()
        stato = riga[pos["STATO_AMMINISTRATIVO"]].strip()
        if fornitura == FORNITURA_OTC:
            tipo = "OTC"
        elif fornitura == FORNITURA_SOP:
            tipo = "SOP"
        else:
            if "non soggett" in fornitura.lower():
                altre_non_soggette[fornitura] = altre_non_soggette.get(fornitura, 0) + 1
            continue
        if stato != "Autorizzata":
            continue
        farmaco = {
            "aic": riga[pos["CODICE_AIC"]].strip(),
            "cod_farmaco": riga[pos["COD_FARMACO"]].strip(),
            "nome": pulisci_testo(riga[pos["DENOMINAZIONE"]]),
            "confezione": pulisci_testo(riga[pos["DESCRIZIONE"]]),
            "ditta": pulisci_testo(riga[pos["RAGIONE_SOCIALE"]]),
            "omeopatico": riga[pos["TIPO_PROCEDURA"]].strip() == "Omeopatico",
            "forma": pulisci_testo(riga[pos["FORMA"]]),
            "principio": pulisci_testo(riga[pos["PA_ASSOCIATI"]]),
            "fornitura": fornitura,
            "tipo": tipo,
        }
        if farmaco["aic"] == "" or farmaco["nome"] == "":
            continue
        conteggi[tipo] = conteggi[tipo] + 1
        if farmaco["omeopatico"]:
            conteggi["omeopatici"] = conteggi["omeopatici"] + 1
        tenute.append(farmaco)
    file_csv.close()
    if intestazione is None:
        raise RuntimeError("Il file dei farmaci è vuoto")
    for fornitura in altre_non_soggette:
        print("ATTENZIONE: c'è una fornitura 'non soggetta' nuova che non tengo: " + fornitura)
    return tenute, conteggi


def principio_per_ricerca(farmaco):
    # Il principio attivo serve solo per cercare: lo teniamo in minuscolo,
    # e non lo ripetiamo se è uguale al nome.
    principio = farmaco["principio"].lower()
    if principio == "n.d." or principio in farmaco["nome"].lower():
        return ""
    # Le liste molto lunghe (omeopatici complessi) le accorciamo all'ultima "/" utile
    if len(principio) > 80:
        taglio = principio.rfind("/", 0, 80)
        if taglio > 0:
            principio = principio[0:taglio]
        else:
            principio = principio[0:80]
    return principio


def prepara_righe_farmaci(farmaci):
    # Gli omeopatici hanno decine di confezioni per ogni farmaco (una per diluizione):
    # in tutto sono 74.000 righe, troppe. Per loro teniamo UNA riga per farmaco
    # (codice farmaco AIC di 6 cifre) con la forma; la diluizione si scrive nelle note.
    gruppi_omeopatici = {}
    for farmaco in farmaci:
        if farmaco["omeopatico"]:
            codice = farmaco["cod_farmaco"]
            if codice not in gruppi_omeopatici:
                gruppi_omeopatici[codice] = []
            gruppi_omeopatici[codice].append(farmaco)

    da_ordinare = []
    for farmaco in farmaci:
        if farmaco["omeopatico"] and len(gruppi_omeopatici[farmaco["cod_farmaco"]]) > 1:
            continue
        confezione = confezione_leggibile(farmaco["confezione"])
        if farmaco["omeopatico"]:
            confezione = confezione + " (omeopatico)"
        nome = nome_leggibile(farmaco["nome"])
        riga = [nome, confezione, farmaco["ditta"], farmaco["aic"], principio_per_ricerca(farmaco), farmaco["tipo"]]
        da_ordinare.append([chiave_ordinamento(nome + " " + confezione), riga])

    for codice in gruppi_omeopatici:
        gruppo = gruppi_omeopatici[codice]
        if len(gruppo) < 2:
            continue
        primo = gruppo[0]
        forme = []
        for farmaco in gruppo:
            if farmaco["forma"] != "" and farmaco["forma"] != "Non nota" and farmaco["forma"] not in forme:
                forme.append(farmaco["forma"])
        if len(forme) == 0:
            testo_forme = "varie confezioni"
        elif len(forme) > 3:
            testo_forme = ", ".join(forme[0:3]).lower() + "..."
        else:
            testo_forme = ", ".join(forme).lower()
        confezione = testo_forme + " (omeopatico, " + str(len(gruppo)) + " diluizioni)"
        nome = nome_leggibile(primo["nome"])
        riga = [nome, confezione, primo["ditta"], codice, principio_per_ricerca(primo), primo["tipo"]]
        da_ordinare.append([chiave_ordinamento(nome + " " + confezione), riga])

    da_ordinare.sort()
    ditte = []
    posizione_ditta = {}
    righe = []
    for coppia in da_ordinare:
        riga = coppia[1]
        ditta = riga[2]
        if ditta not in posizione_ditta:
            posizione_ditta[ditta] = len(ditte)
            ditte.append(ditta)
        riga[2] = posizione_ditta[ditta]
        righe.append(riga)
    return ditte, righe, len(gruppi_omeopatici)


# ---------------------------------------------------------------------------
# Dispositivi medici (Ministero della Salute)
# ---------------------------------------------------------------------------
def trova_famiglia(codice_cnd):
    for escluso in ESCLUSI:
        if codice_cnd.startswith(escluso):
            return -1
    for numero in range(len(FAMIGLIE)):
        if codice_cnd.startswith(FAMIGLIE[numero][0]):
            return numero
    return -1


def leggi_dispositivi(percorso_zip, oggi):
    conteggi = {"lette": 0, "scartate_righe_rotte": 0, "in_commercio": 0, "nelle_famiglie": 0}
    righe_per_famiglia = []
    for famiglia in FAMIGLIE:
        righe_per_famiglia.append(0)
    archivio = zipfile.ZipFile(percorso_zip)
    nome_csv = None
    for nome in archivio.namelist():
        if nome.lower().endswith(".csv"):
            nome_csv = nome
    if nome_csv is None:
        raise RuntimeError("Nello zip dei dispositivi non c'è un file CSV")
    file_csv = io.TextIOWrapper(archivio.open(nome_csv), encoding="utf-8", errors="replace", newline="")
    lettore = csv.reader(file_csv, delimiter=";", quotechar='"')
    intestazione = None
    unici = {}
    for riga in lettore:
        if intestazione is None:
            intestazione = riga
            pos = posizioni_colonne(intestazione, COLONNE_DISPOSITIVI, "dei dispositivi")
            numero_colonne = pos["data_fine_commercio"] + 1
            continue
        conteggi["lette"] = conteggi["lette"] + 1
        if len(riga) < numero_colonne:
            conteggi["scartate_righe_rotte"] = conteggi["scartate_righe_rotte"] + 1
            continue
        # Solo la versione valida della scheda (fine validità 9999-12-31)
        if not riga[pos["data_fine_validita"]].strip().startswith("9999"):
            continue
        # Solo quelli ancora in commercio (data di fine commercio vuota o futura)
        fine_commercio = riga[pos["data_fine_commercio"]].strip()[0:10]
        if fine_commercio != "" and fine_commercio <= oggi:
            continue
        conteggi["in_commercio"] = conteggi["in_commercio"] + 1
        famiglia = trova_famiglia(riga[pos["classificazione_cnd"]].strip())
        if famiglia < 0:
            continue
        nome = pulisci_testo(riga[pos["denominazione_commerciale"]])
        fabbricante = pulisci_testo(riga[pos["fabbricante_assemblatore"]])
        progressivo = riga[pos["progressivo_dm_ass"]].strip()
        if nome == "" or not progressivo.isdigit():
            continue
        conteggi["nelle_famiglie"] = conteggi["nelle_famiglie"] + 1
        righe_per_famiglia[famiglia] = righe_per_famiglia[famiglia] + 1
        # Togliamo i doppioni: stesso nome commerciale e stesso fabbricante.
        # Teniamo il numero di registrazione più basso (così il codice non cambia ogni mese).
        chiave = nome.upper() + "|" + fabbricante.upper()
        numero = int(progressivo)
        if chiave in unici:
            if numero < unici[chiave][3]:
                unici[chiave][3] = numero
        else:
            unici[chiave] = [nome, fabbricante, famiglia, numero]
    file_csv.close()
    archivio.close()
    if intestazione is None:
        raise RuntimeError("Il file dei dispositivi è vuoto")
    return unici, conteggi, righe_per_famiglia


def prepara_righe_dispositivi(unici):
    da_ordinare = []
    for chiave in unici:
        dispositivo = unici[chiave]
        nome = nome_leggibile(dispositivo[0])
        da_ordinare.append([chiave_ordinamento(nome), nome, dispositivo[1], dispositivo[2], dispositivo[3]])
    da_ordinare.sort()
    fabbricanti = []
    posizione_fabbricante = {}
    righe = []
    unici_per_famiglia = []
    for famiglia in FAMIGLIE:
        unici_per_famiglia.append(0)
    for elemento in da_ordinare:
        fabbricante = elemento[2]
        if fabbricante not in posizione_fabbricante:
            posizione_fabbricante[fabbricante] = len(fabbricanti)
            fabbricanti.append(fabbricante)
        righe.append([elemento[1], posizione_fabbricante[fabbricante], elemento[3], elemento[4]])
        unici_per_famiglia[elemento[3]] = unici_per_famiglia[elemento[3]] + 1
    return fabbricanti, righe, unici_per_famiglia


# ---------------------------------------------------------------------------
# Scrittura dei file
# ---------------------------------------------------------------------------
def testo_json_compatto(dati):
    return json.dumps(dati, ensure_ascii=False, separators=(",", ":"))


def leggi_file_testo(percorso):
    if not os.path.exists(percorso):
        return None
    file_testo = open(percorso, encoding="utf-8")
    testo = file_testo.read()
    file_testo.close()
    return testo


def scrivi_file_testo(percorso, testo):
    # Scrive prima un file temporaneo e poi lo sostituisce: niente file a metà
    temporaneo = percorso + ".nuovo"
    file_testo = open(temporaneo, "w", encoding="utf-8", newline="\n")
    file_testo.write(testo)
    file_testo.close()
    os.replace(temporaneo, percorso)


def main():
    analizzatore = argparse.ArgumentParser(description="Prepara l'elenco dei prodotti per l'app della parafarmacia")
    analizzatore.add_argument("--cartella-download", required=True,
                              help="cartella dove scaricare (o trovare) i file di AIFA e del Ministero")
    argomenti = analizzatore.parse_args()
    cartella = os.path.abspath(argomenti.cartella_download)
    if not os.path.isdir(cartella):
        os.makedirs(cartella)

    oggi = datetime.date.today().isoformat()
    print("Oggi: " + oggi)

    # 1) Scarica (o riusa) i file
    percorso_farmaci = prepara_file_farmaci(cartella)
    percorso_dispositivi = prepara_file_dispositivi(cartella)

    # 2) Farmaci senza ricetta
    print("Leggo i farmaci...")
    farmaci, conteggi_farmaci = leggi_farmaci(percorso_farmaci)
    ditte, righe_farmaci, numero_omeopatici = prepara_righe_farmaci(farmaci)

    # Controllo di sicurezza: nessun farmaco con obbligo di ricetta
    for farmaco in farmaci:
        if farmaco["fornitura"] != FORNITURA_OTC and farmaco["fornitura"] != FORNITURA_SOP:
            raise RuntimeError("Errore: un farmaco con ricetta è finito nell'elenco: " + farmaco["aic"])

    # 3) Dispositivi medici da banco
    print("Leggo i dispositivi medici (ci vuole circa un minuto)...")
    unici, conteggi_dispositivi, righe_per_famiglia = leggi_dispositivi(percorso_dispositivi, oggi)
    fabbricanti, righe_dispositivi, unici_per_famiglia = prepara_righe_dispositivi(unici)

    # 4) Controlli minimi: se non tornano, la fonte è cambiata e non scriviamo niente
    problemi = []
    if conteggi_farmaci["lette"] < MINIMO_RIGHE_FARMACI:
        problemi.append("righe dei farmaci troppo poche: " + str(conteggi_farmaci["lette"]))
    if len(righe_farmaci) < MINIMO_FARMACI_TENUTI:
        problemi.append("farmaci tenuti troppo pochi: " + str(len(righe_farmaci)))
    if conteggi_dispositivi["lette"] < MINIMO_RIGHE_DISPOSITIVI:
        problemi.append("righe dei dispositivi troppo poche: " + str(conteggi_dispositivi["lette"]))
    if len(righe_dispositivi) < MINIMO_DISPOSITIVI_TENUTI:
        problemi.append("dispositivi tenuti troppo pochi: " + str(len(righe_dispositivi)))

    famiglie_brevi = []
    for famiglia in FAMIGLIE:
        famiglie_brevi.append(famiglia[1])

    dati_farmaci = {
        "fonte": "AIFA - Anagrafica dei farmaci, licenza CC BY 4.0",
        "aggiornato": oggi,
        "colonne": ["nome", "confezione", "ditta", "codice AIC", "principio attivo", "OTC o SOP"],
        "ditte": ditte,
        "righe": righe_farmaci,
    }
    dati_dispositivi = {
        "fonte": "Ministero della Salute - Banca dati dei dispositivi medici, licenza IODL 2.0",
        "aggiornato": oggi,
        "colonne": ["nome", "fabbricante", "famiglia", "numero di registrazione (DM)"],
        "famiglie": famiglie_brevi,
        "fabbricanti": fabbricanti,
        "righe": righe_dispositivi,
    }
    testo_farmaci = testo_json_compatto(dati_farmaci)
    testo_dispositivi = testo_json_compatto(dati_dispositivi)

    percorso_info = os.path.join(CARTELLA_PRODOTTI, "info.json")
    percorso_json_farmaci = os.path.join(CARTELLA_PRODOTTI, "farmaci.json")
    percorso_json_dispositivi = os.path.join(CARTELLA_PRODOTTI, "dispositivi.json")

    # Se i dati sono uguali a quelli di prima (data a parte), non cambiamo niente:
    # così il workflow non fa un commit inutile e il browser riusa la sua copia.
    data_vecchia = None
    testo_info_vecchio = leggi_file_testo(percorso_info)
    if testo_info_vecchio is not None:
        try:
            data_vecchia = json.loads(testo_info_vecchio).get("aggiornato")
        except ValueError:
            data_vecchia = None
    if data_vecchia is not None:
        uguale_farmaci = leggi_file_testo(percorso_json_farmaci) == testo_farmaci.replace('"aggiornato":"' + oggi + '"', '"aggiornato":"' + data_vecchia + '"')
        uguale_dispositivi = leggi_file_testo(percorso_json_dispositivi) == testo_dispositivi.replace('"aggiornato":"' + oggi + '"', '"aggiornato":"' + data_vecchia + '"')
        if uguale_farmaci and uguale_dispositivi:
            oggi = data_vecchia
            dati_farmaci["aggiornato"] = oggi
            dati_dispositivi["aggiornato"] = oggi
            testo_farmaci = testo_json_compatto(dati_farmaci)
            testo_dispositivi = testo_json_compatto(dati_dispositivi)
            print("I dati non sono cambiati: tengo la data " + oggi)

    dati_info = {
        "aggiornato": oggi,
        "fonti": [
            {"nome": "AIFA – Anagrafica dei farmaci (solo senza obbligo di ricetta)", "licenza": "CC BY 4.0",
             "link": "https://www.aifa.gov.it/open-data", "quanti": len(righe_farmaci)},
            {"nome": "Ministero della Salute – Dispositivi medici (solo da banco)", "licenza": "IODL 2.0",
             "link": "https://www.dati.salute.gov.it/it/dataset/dispositivi-medici/", "quanti": len(righe_dispositivi)},
        ],
    }
    testo_info = json.dumps(dati_info, ensure_ascii=False, indent=2) + "\n"

    byte_farmaci = len(testo_farmaci.encode("utf-8"))
    byte_dispositivi = len(testo_dispositivi.encode("utf-8"))
    byte_info = len(testo_info.encode("utf-8"))
    byte_totali = byte_farmaci + byte_dispositivi + byte_info
    if byte_totali > MASSIMO_BYTE:
        problemi.append("i file sarebbero troppo grandi: " + str(byte_totali) + " byte")

    # 5) Riassunto
    print("")
    print("=== RIASSUNTO ===")
    print("Farmaci: righe lette " + str(conteggi_farmaci["lette"])
          + ", tenute (autorizzate e senza ricetta) " + str(len(farmaci))
          + " (OTC " + str(conteggi_farmaci["OTC"]) + ", SOP " + str(conteggi_farmaci["SOP"])
          + ", di cui omeopatici " + str(conteggi_farmaci["omeopatici"]) + ")")
    print("  righe nell'elenco: " + str(len(righe_farmaci))
          + " (gli omeopatici diventano una riga per farmaco: " + str(numero_omeopatici) + ")")
    print("Dispositivi: righe lette " + str(conteggi_dispositivi["lette"])
          + ", in commercio " + str(conteggi_dispositivi["in_commercio"])
          + ", nelle famiglie scelte " + str(conteggi_dispositivi["nelle_famiglie"])
          + ", senza doppioni " + str(len(righe_dispositivi)))
    print("Dispositivi per famiglia (codice CND, righe, senza doppioni):")
    for numero in range(len(FAMIGLIE)):
        print("  " + FAMIGLIE[numero][0].ljust(12) + str(righe_per_famiglia[numero]).rjust(7)
              + str(unici_per_famiglia[numero]).rjust(7) + "  " + FAMIGLIE[numero][1])
    print("Grandezza: farmaci.json " + str(round(byte_farmaci / 1024)) + " KB, dispositivi.json "
          + str(round(byte_dispositivi / 1024)) + " KB, info.json " + str(byte_info) + " byte, in tutto "
          + str(round(byte_totali / 1024 / 1024, 2)) + " MB")
    if byte_totali > OBIETTIVO_BYTE:
        print("ATTENZIONE: si superano i 3 MB, conviene togliere qualche famiglia di dispositivi")

    if len(problemi) > 0:
        print("")
        print("ERRORE: non scrivo niente, i file vecchi restano. Problemi:")
        for problema in problemi:
            print("  - " + problema)
        sys.exit(1)

    # 6) Scrittura (solo se è andato tutto bene)
    if not os.path.isdir(CARTELLA_PRODOTTI):
        os.makedirs(CARTELLA_PRODOTTI)
    scrivi_file_testo(percorso_json_farmaci, testo_farmaci)
    scrivi_file_testo(percorso_json_dispositivi, testo_dispositivi)
    scrivi_file_testo(percorso_info, testo_info)
    print("Scritti i file in " + CARTELLA_PRODOTTI)


if __name__ == "__main__":
    main()
