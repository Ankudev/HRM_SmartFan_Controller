# HRM SmartFan v2: sterownik wentylatora treningowego DIY

Zbudowałem HRM SmartFan do treningów na trenażerze rowerowym i bieżni. Sterownik odbiera tętno z pasa BLE i na tej podstawie zmienia nastawę regulatora fazowego wentylatora. Do obsługi służą dwa przyciski, ekran GC9A01 oraz lokalny panel WWW na ESP32-S3.

**Nastawa od 0 do 100%** to wartość używana przez oprogramowanie do sterowania. Zmierzona moc elektryczna, obroty i przepływ powietrza zależą od konkretnego napędu.

**Na skróty:** [Wydanie v2.4 (pliki `.bin`)](https://github.com/Ankudev/HRM_SmartFan_Controller/releases/tag/v2.4) | [Lista części i schemat](#lista-części-bom-i-schemat-połączeń) | [Wgranie przez Arduino IDE](#szybkie-wgranie-przez-arduino-ide) | [Obsługa i panel WWW](#obsługa-na-co-dzień) | [Dokumentacja `docs/`](docs/)

---

## Co potrafi sterownik

- Odbiera pomiar z pasów wystawiających usługę BLE Heart Rate Service (`0x180D`) i charakterystykę Heart Rate Measurement (`0x2A37`). Dotychczasowy raport opisuje próbę z Garmin HRM-Pro+. Inne modele wymagają sprawdzenia. Pas z rotującym adresem może wymagać ponownego wyboru.
- W trybie `AUTO` dobiera nastawę na podstawie pięciu konfigurowalnych progów tętna, histerezy i filtru. W trybie `MANUAL` nastawę wybierasz ręcznie. Próg Z1 i podtrzymanie po wysiłku służą sterowaniu nawiewem.
- Ma lokalny panel WWW pod adresem `http://192.168.4.1` w sieci `SmartFan`. Po połączeniu urządzenia z routerem możesz użyć `http://smartfan.local`, jeśli sieć obsługuje mDNS, lub lokalnego adresu IP.
- Umożliwia wybór pasa, zmianę ustawień oraz wgranie obrazu aplikacji przez Web OTA. Fizyczne przyciski obsługują podstawowe tryby, wybór pasa i okno konfiguracji BLE.
- W dokumentacji odbioru opisuję oddzielnie wyniki kompilacji, dotychczasowe próby oraz pomiary potrzebne dla konkretnego napędu.

---

## Lista części (BOM) i schemat połączeń

### Potrzebne części
1. **Mikrokontroler:** płytka `ESP32-S3`. Konfiguracja referencyjna używa 8 MB pamięci flash, np. na `ESP32-S3-DevKitC-1-N8`. Oznaczenie N16 wskazuje 16 MB. Dobierz ustawienia do faktycznego modułu i jego schematu partycji. [Warianty płytek Espressif](https://docs.espressif.com/projects/esp-idf/en/v5.0/esp32s3/hw-reference/esp32s3/user-guide-devkitc-1.html)
2. **Wyświetlacz:** okrągły ekran IPS `GC9A01 1.28" 240x240 SPI` (3,3 V).
3. **Moduł wykonawczy AC:** `RobotDyn AC Light Dimmer Module` (z wejściem `PSM` i detekcją zera `Z-C`).
4. **Przyciski:** 2 przyciski chwilowe (tact-switch lub przyciski obudowy) zwierające do `GND` (`PAIR` oraz `CONFIG`).
5. **Wentylator:** wentylator 230 V AC, 50 Hz z silnikiem, którego producent dopuszcza regulację fazową. Parametry pracy trzeba ustalić dla używanego modelu.

### Wyprowadzenia (Pinout ESP32-S3)

| Podzespół | Sygnał | Pin ESP32-S3 | Uwagi |
|---|---|---:|---|
| **Ekran GC9A01 (SPI)** | `SCK` (`SCL`) | **GPIO 10** | Zegar SPI2 |
| | `MOSI` (`SDA`) | **GPIO 11** | Dane SPI2 |
| | `CS` | **GPIO 9** | Chip Select |
| | `DC` | **GPIO 8** | Data / Command |
| | `RST` (`RESET`) | **GPIO 14** | Reset ekranu |
| | `BL` (`BLK`) | **GPIO 2** | Podświetlenie (aktywne stanem wysokim) |
| | `VCC` / `GND` | `3V3` / `GND` | Zasilanie 3,3 V |
| **Moduł RobotDyn AC** | `Z-C` (Zero-Cross) | **GPIO 4** | Wejście detekcji zera (`INPUT_PULLUP`, zbocze narastające) |
| | `PSM` (`GATE` / `PWM`) | **GPIO 18** | Wyjście impulsów na bramkę triaka (`pull-down` przy starcie) |
| | `VCC` / `GND` | `3V3` / `GND` | Logika 3,3 V (transoptory na module) |
| **Przyciski i dioda** | Przycisk `PAIR` | **GPIO 12** | Zwiera do `GND` (`INPUT_PULLUP`) |
| | Przycisk `CONFIG` | **GPIO 16** | Zwiera do `GND` (`INPUT_PULLUP`) |
| | Dioda `LED` | **GPIO 13** | Świeci, gdy nawiew pracuje |

> Wyprowadzenia powyżej dotyczą strony sterującej. Przed podłączeniem modułu sprawdź jego konkretną wersję, zaciski, zgodność poziomów logicznych i izolację zgodnie z [procedurą odbioru](docs/SPRZET_I_ODBIOR.md).

---

## Szybkie wgranie przez Arduino IDE

1. Zainstaluj **Arduino IDE 2.x**.
2. W menedżerze płytek (*Tools -> Board -> Boards Manager*) zainstaluj pakiet **`esp32 by Espressif Systems`** w wersji **`3.3.5`** (biblioteka `NimBLE-Arduino 2.3.7` wymaga struktury kontrolera BT z ESP-IDF v5.5 użytej właśnie w wersji `3.3.5`).
3. W menedżerze bibliotek (*Tools -> Manage Libraries*) zainstaluj:
   - **`NimBLE-Arduino`** w wersji **`2.3.7`**,
   - **`LovyanGFX`** w wersji **`1.2.19`**.
4. Otwórz szkic [`firmware/SmartFan/SmartFan.ino`](firmware/SmartFan/SmartFan.ino).
5. Wybierz płytkę **`ESP32S3 Dev Module`** zgodnie z [konfiguracją referencyjną](versions.json) (*Flash Size: 8MB*, *Flash Mode: DIO*, *Partition Scheme: Default 8MB with spiffs*, *PSRAM: Disabled*, *USB Mode: Hardware CDC and JTAG*, *USB CDC On Boot: Disabled*) i kliknij **Upload (`->`)**.
6. W pliku [`firmware/SmartFan/src/Board.h`](firmware/SmartFan/src/Board.h) domyślnie włączyłem profil sprzętowy `#define FAN_AC_HARDWARE 1`. Jeśli chcesz przetestować sam ekran i menu na biurku bez podłączania modułu AC, użyj `.\scripts\Build.ps1 -Profile dry-run` lub ustaw `FAN_AC_HARDWARE 0` przy lokalnej kompilacji w IDE.

---

## Obsługa na co dzień

### 1. Panel w telefonie (iOS i Android)
1. Połącz telefon z siecią Wi-Fi **`SmartFan`** (jest otwarta i działa lokalnie bez internetu).
2. Jeśli telefon nie otworzy panelu automatycznie, wejdź w przeglądarce pod adresem **`http://192.168.4.1`**. Przy każdej sekcji i parametrze znajdziesz ikonę **`?`**, która po dotknięciu wyświetla okienko z wyjaśnieniem danej funkcji.
3. Żeby sparować pas tętna, załóż go na klatkę, kliknij **"Skanuj pasy HR w pobliżu"**, a gdy pojawi się na liście, kliknij **"Połącz"**. Sterownik zapisze adres pasa w pamięci NVS i na kolejnych treningach połączy się z nim sam.
4. Wybierz tryb **`AUTO (HR)`** (nastawa zależy od tętna) albo **`MANUAL`** (wybierasz nastawę suwakiem).

### 2. Po co i jak połączyć sterownik z domowym Wi-Fi (`http://smartfan.local`)?
Domyślnie telefon łączy się bezpośrednio z siecią wentylatora (`SmartFan` pod adresem `192.168.4.1`). Taka sieć działa bez routera i sama nie zapewnia dostępu do internetu.

Jeśli podczas treningu używasz na telefonie aplikacji, które wymagają internetu lub domowej sieci (takich jak *Zwift Companion*, *Spotify* czy *YouTube*):
1. Na samym dole panelu `192.168.4.1` rozwiń zakładkę **"Połączenie z domowym Wi-Fi (opcjonalne)"**.
2. Kliknij **"Wyszukaj sieci Wi-Fi w pobliżu"** i wybierz ze znalezionej listy swój domowy router.
3. Wpisz hasło do swojego Wi-Fi i kliknij **"Połącz z wybraną siecią"**.
4. Od tej chwili Twój telefon może cały czas pozostawać w domowym Wi-Fi (masz internet i *Zwift Companion*), a panel wentylatora otworzysz w przeglądarce pod adresem **`http://smartfan.local`** w sieci obsługującej mDNS (lub po adresie IP wyświetlanym na pasku statusu). Własna sieć `SmartFan` (`192.168.4.1`) nadal działa w tle jako zapasowa.

### 3. Aktualizacja oprogramowania przez Wi-Fi (Web OTA)
Gdy pojawi się nowa wersja programu, nie musisz rozkręcać obudowy ani podłączać kabla USB do płytki:
1. Pobierz na telefon lub komputer plik **`SmartFan_OTA.bin`** z zakładki **Releases** na GitHubie. Jeśli kompilujesz kod samodzielnie w Arduino IDE, kliknij w menu *Sketch -> Export Compiled Binary*, a gotowy plik `.bin` pojawi się w folderze projektu.
2. Wejdź w panel sterownika (`http://192.168.4.1` lub `http://smartfan.local`) i rozwiń na samym dole zakładkę **"Aktualizacja oprogramowania (OTA)"**.
3. Wybierz pobrany plik `.bin` i kliknij **"Wgraj aktualizację (.bin)"**.
4. Przeglądarka pokazuje postęp przesyłania. Po udanym zapisie sterownik uruchomi się ponownie. OTA zapisuje partycję aplikacji. Zachowanie ustawień w NVS zależy od zgodności układu partycji i formatu danych z nową wersją.

Przed aktualizacją ustaw `OFF` i odłącz obciążenie. Aktualna wersja wysyła żądanie `OFF` przed zapisem. Nie blokuje ponownego włączenia sterowania w trakcie przesyłania. Panel i Web OTA działają po lokalnym HTTP bez uwierzytelniania aplikacyjnego. Używaj zaufanej sieci. Pobieraj plik OTA ze znanego wydania i weryfikuj udostępnioną sumę, jeśli jest dostępna.

### 4. Co oznaczają poszczególne parametry w panelu?
- **Progi Z1 do Z5 (`Od BPM` i `Nastawa %`).** Nastawa przypisana do każdego progu. Poniżej Z1 sterownik żąda zera po zakończeniu ewentualnego podtrzymania.
- **Krzywa AUTO.** W trybie `Płynny` sterownik interpoluje między sąsiednimi nastawami. W trybie `5 biegów` używa wartości bieżącej strefy.
- **Podtrzymanie (od 0 do 600 s).** Po spadku poniżej Z1 sterownik może przez ustawiony czas utrzymywać nastawę Z1, o ile nadal ma świeży odczyt. Domyślna wartość na świeżej konfiguracji to 60 s.
- **Histereza (od 0 do 10 BPM).** Przy progu 125 BPM i histerezie 3 BPM przejście w górę następuje od 125 BPM, a przejście w dół poniżej 122 BPM.
- **Filtr HR (od 0 do 10 000 ms).** Wygładza zmianę tętna. Wartość 0 wyłącza filtrowanie.
- **Tempo wzrostu i spadku (od 1 do 100 pkt proc./s).** Określa maksymalne tempo zmian nastawy. Wartości domyślne to odpowiednio 15 i 8 pkt proc./s.
- **Domyślna nastawa MANUAL.** Wartość początkowa po uruchomieniu trybu ręcznego przyciskiem. Domyślnie 45%.

### 5. Fizyczne przyciski na obudowie

| Tryb aktualny | Krótkie `PAIR` (`GPIO 12`) | Przytrzymanie `PAIR` (`1,2 s`) | Krótkie `CONFIG` (`GPIO 16`) | Przytrzymanie `CONFIG` (`1,2 s`) |
|---|---|---|---|---|
| **OFF** | Włącz **AUTO** | **Wybór pasa HR** (skan BLE) | Włącz **MANUAL** | Otwórz **KONFIGURACJĘ BLE** |
| **AUTO** | Żądanie **OFF** na naciśnięciu | **OFF** | Brak akcji | Brak akcji |
| **MANUAL** | Żądanie **OFF** na naciśnięciu | **OFF** | Nastawa **+5 pkt proc.** | Nastawa **−5 pkt proc.** |
| **WYBÓR PASA** | Następny pas na liście | Wyjdź do **OFF** | Zatwierdź wybrany pas | Wyjdź do **OFF** |
| **KONFIGURACJA** | Wyjdź do **OFF** | Wyjdź do **OFF** | Brak akcji | **Usuń parowania BLE i hasło AP** |

### 6. Domyślne strefy tętna (tryb AUTO)

| Strefa | Zakres tętna | Nastawa wentylatora |
|---|---|---|
| Poniżej Z1 | `< 105 BPM` | `0%` (wyłączony) |
| **Z1** | `105 do 124 BPM` | `30%` |
| **Z2** | `125 do 144 BPM` | `45%` |
| **Z3** | `145 do 164 BPM` | `60%` |
| **Z4** | `165 do 199 BPM` | `75%` |
| **Z5** | `od 200 BPM` | `95%` |

*(Wszystkie progi BPM, nastawy w procentach, histerezę `3 BPM`, filtr `2000 ms` oraz szybkość rampy możesz zmienić w panelu `http://192.168.4.1` albo skryptem na Windows).*

---

## Konfigurator Windows CLI (opcjonalny)

Poza panelem Wi-Fi w projekcie znajdziesz też skrypt BLE dla Windows ([`client/smartfan.py`](client/smartfan.py)). Parowanie wykonaj w ustawieniach Bluetooth systemu Windows, używając kodu z ekranu sterownika. Skrypt sprawdza CRC-32 ramek.

```powershell
.\scripts\Prepare-Client.ps1
$py = '.\.local\venv\Scripts\python.exe'
& $py .\client\smartfan.py defaults .\ustawienia.json
& $py .\client\smartfan.py validate .\ustawienia.json
& $py .\client\smartfan.py scan
& $py .\client\smartfan.py set .\ustawienia.json
& $py .\client\smartfan.py get
& $py .\client\smartfan.py export .\kopia.json
& $py .\client\smartfan.py import .\kopia.json
```

---

## Budowanie z wiersza poleceń i testy

Kod C++20 ma zestaw testów jednostkowych i integracyjnych uruchamianych na komputerze z **UBSan** oraz **AddressSanitizer**, testy klienta w Pythonie i skrypt sprawdzający sekcje `IRAM`/`DRAM` w pliku ELF (`Inspect-Isr.ps1`):

```powershell
.\scripts\Prepare-Firmware.ps1
.\scripts\Prepare-Host.ps1
.\scripts\Test.ps1
.\scripts\Test.ps1 -AddressSanitizer
.\scripts\Build.ps1 -Profile both
.\scripts\Inspect-Isr.ps1
.\scripts\Package.ps1
```

Szczegóły techniczne opisałem w katalogu [`docs/`](docs/):
- [Architektura systemu i współbieżność](docs/ARCHITEKTURA.md)
- [Raport weryfikacji i powtarzalności kompilacji](docs/RAPORT_WERYFIKACJI.md)
- [Macierz wymagań i testów (T01 do T22, R01 do R06)](docs/MACIERZ_WYMAGAN_I_TESTOW.md)
- [Sprzęt, profil fazowy i procedury odbiorcze](docs/SPRZET_I_ODBIOR.md)
- [Specyfikacja protokołu BLE GATT](docs/PROTOKOL_BLE.md)
- [Audyt redakcyjny i techniczny](docs/AUDYT_REDAKCJI_2026-12-10.md)
- [Zasady języka polskiego w projekcie](docs/ZASADY_JEZYKA_POLSKIEGO.md)

---

## Bezpieczeństwo i informacje prawne

### Napięcie sieciowe 230 V AC
W wariancie sprzętowym (`ac-hardware`) sterownik pracuje z regulatorem fazowym i wentylatorem zasilanym z sieci 220 do 240 V AC, 50 Hz. Wszelkie prace przy obwodach 230 V AC wykonuj przy odłączonym zasilaniu, dbając o izolację galwaniczną i zabezpieczenie nadprądowe. Tryb `OFF` wygasza wysterowanie. Fizyczne odłączenie obwodu od sieci jest oddzielną czynnością. Parametry i wyniki odbioru opisuję w [dokumentacji sprzętowej](docs/SPRZET_I_ODBIOR.md).

### Wyłączenie odpowiedzialności (AS IS)
Ten projekt stworzyłem w celach edukacyjnych i hobbystycznych. Urządzenie nie jest certyfikowanym wyrobem medycznym ani certyfikowanym sprzętem elektrycznym. Cały kod źródłowy oraz dokumentację udostępniam w stanie takim, w jakim się znajdują ("AS IS"), bez żadnych gwarancji. Nie odpowiadam za szkody wynikające z budowy, przerabiania lub używania tego układu.

### Prawa autorskie i biblioteki
Jestem autorem kodu i dokumentacji HRM SmartFan v2. W repozytorium nie ma osobnej licencji dla autorskiej części projektu. Biblioteki zewnętrzne mają własne warunki:
- `Arduino-ESP32` (Espressif Systems), licencja LGPL-2.1,
- `ESP-IDF` (Espressif Systems), licencja Apache-2.0,
- `NimBLE-Arduino` (h2zero / Apache Mynewt), licencja Apache-2.0,
- `LovyanGFX` (lovyan03), licencja BSD-2-Clause,
- `Bleak` oraz pakiety `winrt-*` (PyWinRT), licencja MIT.

### Znaki towarowe
Wymienione w dokumentacji nazwy handlowe i znaki towarowe (w tym Bluetooth, Windows, ESP32-S3, Garmin, Polar, Wahoo, RobotDyn, Android, iOS) należą do ich właścicieli i podałem je wyłącznie informacyjnie.
