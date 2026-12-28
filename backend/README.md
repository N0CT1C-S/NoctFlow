
## Produksi & Keamanan

- Di lokal/dev, `NO_AUTH` default bernilai `true` untuk memudahkan akses.
- Untuk deploy ke VPS atau produksi, **wajib** set `NO_AUTH=false` di environment.
- Scheduler dibatasi minimal interval 10 detik untuk menghindari rate limit API gratis (misal Groq 10 RPM).
