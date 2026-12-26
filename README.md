# NoctFlow

Platform workflow automation self-hosted berbasis node. Dibikin buat ngerangkai alur kerja sendiri tanpa ribet dan nggak bergantung cloud.

## Tampilan

### Login
![Halaman Login](img/Login.png)

### Editor & Eksekusi
![Editor Workflow](img/tes.png)

### AI Build
![AI Build Workflow](img/ai.png)

## Fitur Utama

- Editor visual drag-and-drop (Trigger, Webhook, HTTP Request, Notify, AI Agent, Shell, Condition, Wait, Set)
- AI Build buat nyusun node otomatis dari instruksi teks (bisa pakai Ollama lokal atau OpenAI-compatible API / BYOK)
- Test 1 node dan log eksekusi langsung kelihatan
- Import / Export workflow JSON
- Jadwal otomatis pakai cron/interval
- Onboarding tour interaktif buat pengguna baru

## Tech Stack

- **Frontend:** Svelte, SvelteFlow, Tailwind CSS, Vite
- **Backend:** Golang
- **Landing & Auth:** Next.js

## Cara Jalanin

### Backend
```bash
cd backend
ENABLE_SHELL_NODE=true go run .

### frontend
cd frontend
npm install
npm run dev


## landing page
cd landing
npm install
npm run dev

##struktur folder
NoctFlow/
├── backend/
├── frontend/
├── img/
│   ├── ai.png
│   ├── Login.png
│   └── tes.png
├── landing/
└── README.md
