# Architektura HRM SmartFan v2

Zadanie sterowania zaprojektowałem jako jedynego właściciela trybu pracy, bieżącej próbki HR, rampy oraz wyjścia. Osobne zadania odpowiadają za operacje BLE/NVS oraz obsługę ekranu. Przerwania fazowe otrzymują wyłącznie krótkoterminową zgodę czasową i ograniczoną nastawę.

| Zdarzenie | Tryb po zdarzeniu | Wyjście |
|---|---|---|
| Boot/reset | OFF | 0 |
| Naciśnięcie PAIR w AUTO lub MANUAL | Żądanie OFF | 0 po obsłużeniu żądania, z ograniczeniem opisanym poniżej |
| Wejście/wyjście CONFIG albo wyboru pasa | CONFIG/WYBÓR -> OFF | 0 |
| Świadome AUTO | AUTO | 0 do dwóch świeżych próbek, potem krzywa HR |
| Świadome MANUAL | MANUAL | Rampa do bieżącej nastawy, także bez pasa |
| AUTO bez kontaktu, sesji lub świeżości | AUTO | 0, ponownie dwie świeże próbki |
| Reconnect podczas OFF lub MANUAL | Dotychczasowy | Bez zmiany przez sam reconnect |
| Błędna konfiguracja lub pusty profil | Wybrany tryb widoczny na ekranie | 0, komunikat blokady |
| Błąd inicjalizacji, utrata synchronizacji w pracy, wygaśnięcie zgody lub spóźniony impuls | OFF | 0. Usterkę fazową trzeba zdiagnozować przed restartem |

## Moduły i współbieżność

- Moduł `Core` zawiera walidację i kodowanie konfiguracji, parser HRS, maszynę stanów sterowania oraz logikę backoffu. W module `Phase` umieściłem filtrowanie Z-C, planowanie impulsów i obsługę zgody czasowej, a w `RadioLogic` maszynę stanów radia (wybór pasa, ponawianie połączeń, przejścia do okna CONFIG i kontrola sesji przez interfejs `RadioPort`). Wszystkie te moduły kompiluję bezpośrednio w testach hostowych. Warstwa `Driver` łączy `Phase` ze sprzętowymi rejestrami ESP32-S3 albo z wyjściem symulowanym, natomiast `Radio` jest cienkim adapterem NimBLE/FreeRTOS dla `RadioLogic`.
- Zadanie `ControlTask` przypięte do rdzenia 1 jest jedynym właścicielem trybu i nastawy. Odczytuje przyciski, pobiera zdarzenia HR i publikuje migawkę stanu (`Snapshot`). Po odfiltrowaniu drgań styków naciśnięcie PAIR w AUTO lub MANUAL wybiera OFF. W tej samej iteracji kod może następnie odebrać polecenie z panelu. Nowe polecenie trybu lub nastawy może zmienić wynik przed publikacją wyjścia. Po starcie płytki to zadanie nie wykonuje żadnego zapisu do NVS, skanu BLE ani odświeżania ekranu.
- Moduł `Radio` na rdzeniu 0 obsługuje pojedynczy obiekt klienta HRS używany wielokrotnie. Przed zmianą roli lub ponownym łączeniem zamyka aktywny link i czeka na potwierdzony stan rozłączenia. Stos NimBLE oraz obiekty GATT pozostają w pamięci przez cały czas pracy urządzenia. Wejście w tryb CONFIG zamyka sesję HR bez niszczenia stosu, co zapobiega zwalnianiu wskaźników, z których mógłby jeszcze korzystać callback.
- Funkcję zwrotną powiadomień przypisałem do generacji subskrypcji. Kopiuje on ograniczony komunikat do kolejki, zadanie radia odrzuca obce generacje, a pętla sterowania niezależnie weryfikuje identyfikator sesji. W razie przepełnienia kolejki sterowanie opróżnia ją, unieważnia pomiar i w trybie AUTO wymaga odebrania dwóch kolejnych poprawnych próbek. Tryb MANUAL działa niezależnie od odczytów HR.
- `ConfigBle` przekazuje odebrane fragmenty z callbacku do zadania radia, które weryfikuje token połączenia, aktywne okno fizyczne, autoryzację i spójność ramki. Przepełnienie kolejki RX natychmiast zamyka sesję. Moduł `Storage` obsługuje pamięć NVS z poziomu tego samego zadania. Pełna konfiguracja trafia do zadania sterowania przez kolejkę o długości 1. Bieżący tryb, nastawa chwilowa ani impulsy nie są zapisywane w NVS.
- `Display` odczytuje kopię stanu co 150 ms. Bufor ekranu 240 x 240 przy głębi 8 bitów zajmuje około 56,25 KiB. Na ekranie stosuję polskie komunikaty zapisane w czystym ASCII.

## Krzywa, filtr i czasy

Nastawa bazowa poniżej pierwszego progu wynosi zero. Kolejne domyślne wartości to 30, 45, 60, 75 i 95 dla progów wynoszących odpowiednio 105, 125, 145, 165 i 200 BPM. Progi stanowią dolne granice stref, a ostatnia strefa obejmuje każdy wyższy, wiarygodny wynik. Histereza obniża próg wyjścia z aktualnej strefy o 3 BPM. Nastawa zerowa pomija rampę oraz minimalny próg wysterowania.

Za wiarygodne uznaję tętno w zakresie 25-250 BPM. Flagi kontaktu rozróżniają kontakt obecny, nieobecny oraz nieznany. Parser obsługuje pomiar 8- i 16-bitowy, waliduje opcjonalne pole energii oraz parzystą listę jednego lub więcej interwałów RR (choć samych wartości energii i RR nie wykorzystuję do sterowania). Niekompletne pola opcjonalne unieważniają całą ramkę, natomiast bity RFU we flagach są ignorowane zgodnie ze specyfikacją [Bluetooth SIG Heart Rate Service](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/HRS_v1.0/out/en/index-en.html).

Filtr wykładniczy korzysta z czasu odbioru próbki. Domyślna stała bazowa wynosi 2000 ms. Przy wzroście program stosuje jedną czwartą stałej bazowej, a przy spadku jej dwukrotność. Wartość 0 wyłącza filtr. W trybie AUTO krzywa może interpolować nastawy. Podtrzymanie po spadku poniżej Z1 korzysta z nastawy Z1 przy nadal świeżym odczycie. Rampa korzysta z bieżącego czasu zadania z krokiem ograniczonym do 100 ms oraz domyślnym tempem wzrostu 15 pkt/s i spadku 8 pkt/s. Pierwsza niezerowa nastawa rusza od zatwierdzonego minimum albo z opcjonalnego profilu rozruchu. Limit świeżości pomiaru wynosi 5 s od ostatniej poprawnej próbki. Po wykryciu braku kontaktu sterownik zeruje nastawę AUTO bez czekania na upływ limitu. Czasy względne w oprogramowaniu układowym liczę jako różnice liczników bez znaku, a timer fazy korzysta z 54-bitowego licznika sprzętowego od momentu startu.

Tryb wyboru pasa wyświetla do 12 kandydatów i nadaje priorytet urządzeniom reklamującym usługę HRS, ale uwzględnia także pasy bez reklamy UUID. Zapis wybranego pasa następuje dopiero po potwierdzeniu usługi `180D`, charakterystyki `2A37`, deskryptora CCCD `2902`, aktywnej subskrypcji oraz odebraniu pierwszej poprawnej próbki. Procedura reconnect korzysta z zapamiętanego adresu i jego typu z backoffem 1-30 s. Jeśli pas używa losowego adresu zmieniającego się w czasie, może wymagać ponownego ręcznego wyboru, ponieważ w wersji v2 nie rozwiązuję tożsamości pasa przez klucz IRK. Okno wyboru pasa trwa 60 s.

## Ścieżka fazowa

Sterownik fazowy ma wyłączną własność timera TG1/T0. Korzystam ze źródła taktowania XTAL 40 MHz z podziałem do 1 MHz. W środowisku Arduino ESP Timer używa układu SYSTIMER, a grupa timera nie jest resetowana podczas inicjalizacji. Uzyskanie gotowości wymaga trzech kolejnych odstępów Z-C od 9000 do 11000 µs. Zbyt wczesne zbocze nie przesuwa punktu odniesienia. Kod może zachować synchronizację w trakcie pracy przy krótkim przekroczeniu górnej granicy, stosując licznik usterek miękkich. Przekroczenie okna mostkowania, limitu błędów lub warunku budżetu impulsu blokuje sterowanie zgodnie z regułami modułu `Phase`. Przerwanie alarmu planuje koniec impulsu przed podniesieniem linii PSM. Opóźnienie alarmu startu większe niż 100 µs pomija impuls i zwiększa licznik usterek miękkich.

Współdzielony spinlock synchronizuje zadanie właściciela sterowania i obie procedury ISR. Przejście w tryb OFF w sekcji krytycznej natychmiast ustawia stan niski na GPIO, kasuje rejestr alarmu, czyści status przerwania i usuwa plan fazy. Zgoda czasowa wygasa po 30 ms bez odświeżenia przez pętlę sterowania. Timer końca impulsu dokańcza wygaszenie wyjścia nawet w razie zatrzymania głównego zadania. W profilu sprzętowym w obsłudze przerwań zastosowałem niskopoziomowe funkcje LL operujące bezpośrednio na rejestrach zamiast wysokopoziomowego sterownika GPTimer, ponieważ jego publiczne funkcje sterujące w przypiętej wersji SDK nie są umieszczone w pamięci IRAM. Skrypt kontroli pliku ELF weryfikuje sekcje kodu i danych oraz drzewo wywołań w ścieżce AC. Zobacz dokumentację: [Arduino-ESP32 3.3.5](https://github.com/espressif/arduino-esp32/releases/tag/3.3.5) oraz [ESP-IDF GPTimer](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/gptimer.html).

## Lokalny panel WWW

Panel obsługuje AP SmartFan, połączenie z routerem i mDNS. Odczytuje migawkę sterowania, a polecenia przekazuje do `ControlTask` przez kolejkę. Nazwy dostarczone przez skan są wyświetlane jako tekst. Główna konfiguracja korzysta z rekordu NVS. Kształt krzywej i czas podtrzymania mają osobne klucze.

Fizyczne okno CONFIG i uwierzytelnienie dotyczą konfiguratora GATT. Panel WWW i OTA obsługuje lokalny HTTP bez osobnego uwierzytelniania aplikacyjnego. OTA wysyła żądanie OFF, następnie korzysta z klasy `Update` i restartuje urządzenie po zgłoszeniu powodzenia. Bieżący kod nie potwierdza stanu OFF przed rozpoczęciem zapisu, nie blokuje sterowania na czas zapisu i nie sprawdza własnego podpisu wydawcy.

## Budżety do odbioru

| Element | Budżet lub ograniczenie |
|---|---|
| Sterowanie | Przerwa 5 ms między iteracjami. Docelowo 99% odstępów do 10 ms w normalnej pracy |
| Fizyczne OFF | Debounce 20 ms. Stanowiskowy cel do 35 ms od stabilnego naciśnięcia do ostatniego aktywnego PSM |
| Zawieszona pętla | Zgoda 30 ms. Model sprawdza odrzucenie nowych impulsów po jej wygaśnięciu |
| Stosy aplikacji | Przydział 4 KiB na sterowanie, 8 KiB na radio. Cel zapasu co najmniej 512 B w każdym zadaniu |
| RAM | Cel co najmniej 48 KiB wolnej sterty po inicjalizacji oraz podczas konfiguracji, z uwzględnieniem bufora ekranu |
| Pamięć flash | Docelowy rozmiar obrazu aplikacji do 1 MiB na profilu referencyjnym |
| Opóźnienie ISR | Nowy impuls dopuszczalny do 100 us po planowanej chwili. Rzeczywisty rozkład wymaga pomiarów |

Przerwanie GPIO skonfigurowałem na poziomie 1, a alarm timera na poziomie 2. Statyczna kontrola czasu i sekcji pamięci dotyczy skompilowanego obrazu, natomiast rzeczywiste pomiary latencji, jittera i zużycia pamięci dynamicznej wchodzą w zakres prób stanowiskowych H01-H02.
