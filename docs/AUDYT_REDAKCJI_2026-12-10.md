# Audyt redakcyjny i techniczny HRM SmartFan v2

Stan odniesienia to `2bd37fd`. Przegląd objął historię i strukturę repozytorium oraz kontrakty konfiguracji, stanów, radia, fazy, panelu i kompilacji. W stanie bazowym są 64 śledzone pliki w katalogach `docs`, `evidence`, `firmware`, `client`, `tests`, `scripts` i `.github`. README oraz manifest wersji sprawdziłem osobno. Historyczne pliki `evidence` zachowałem, a ich dane traktuję jako dowody właściwe wskazanym rewizjom i środowiskom.

| Obszar | Ustalenie i działanie |
|---|---|
| Profil fazowy | `Board.h` ma wpisane nastawy i `approved=true`. Kod dopuszcza profil po walidacji. Dokumentacja wskazuje, jakie pomiary potwierdzają go na fizycznym zestawie. |
| Nastawy | Procent w panelu to wysterowanie. Ujednoliciłem nazwy parametrów, opis histerezy od 0 do 10 BPM, interpolacji i podtrzymania. |
| HRS | Zgodność oceniam na podstawie usługi i charakterystyki oraz potwierdzonego pomiaru. Próbę z Garmin HRM-Pro+ przytaczam jako historyczną. [Bluetooth SIG](https://www.bluetooth.com/specifications/specs/heart-rate-service-1-0/) |
| NVS i GATT | Ramka konfiguracji GATT zachowuje 30-bajtowe dane konfiguracyjne. Krzywa i podtrzymanie mają osobne klucze NVS. Uzupełniłem dokumentację i zmieniłem komunikat panelu po przekazaniu żądania zapisu, zanim zapis na flash zostanie potwierdzony. |
| Panel WWW | Nazwy urządzeń i sieci są przekazywane do DOM jako tekst. Testy panelu obejmują nazwy ze znakami specjalnymi, wybór właściwej pozycji i komunikat błędu skanowania. |
| Firmware i wydania | CI pobiera wersję CLI, adres indeksu, rdzeń, biblioteki i pełny FQBN z `versions.json`. PR sprawdza dry-run, ac-hardware i panel. Obie kompilacje zapisują SHA-256 artefaktów. Istniejąca publikacja po tagu zachowuje nazwy binariów. |
| Licencja | Repozytorium nie ma osobnego pliku licencyjnego dla autorskiej części. Warunki dla zależności pochodzą od ich autorów. Decyzję o licencji autorskiej pozostawiam właścicielowi. [GitHub Docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) |

## Otwarte punkty

1. `ControlTask.cpp` obsługuje polecenie WWW po przyciskach w tej samej iteracji. Trzeba ustalić pierwszeństwo fizycznego OFF oraz potwierdzić je na płytce pod równoczesnym obciążeniem interfejsu WWW.
2. `WebPanel.cpp` zgłasza żądanie OFF przed zapisem OTA. Aktualna ścieżka nie blokuje ponownego sterowania w trakcie zapisu, nie wymaga uwierzytelnienia na poziomie HTTP i nie weryfikuje własnego podpisu wydawcy. Poprawka powinna objąć sterowanie i testy ścieżek sukcesu, przerwania oraz restartu na płytce.
3. `Storage.cpp` sprawdza zapis podstawowego rekordu, lecz osobne zapisy `smooth` i `cooldown` nie są objęte jego odczytem kontrolnym. Konfigurator GATT wymienia pola rekordu bazowego.
4. Funkcja kodująca odpowiedź skanowania Wi-Fi zastępuje bajty spoza ASCII i ma ograniczony bufor. Skan, wybór i połączenie z sieciami o takich nazwach wymagają oddzielnej próby i zmiany reprezentacji SSID.
5. Próby na ESP32, pomiary Z-C/PSM i odbiór napędu mają protokoły H01 do H03. Przegląd kodu, projekt testowy panelu i kompilacja nie dostarczają wyników tych pomiarów.
