<img src="public/images/favicon_io/android-chrome-512x512.png" alt="WebTalk logo" width="96">

 [!WARNING]
> Readme is inaccurate right now to be updated later since the src folder is being modified


# WebTalk 💬

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5-7952B3?logo=bootstrap&logoColor=white)](https://getbootstrap.com)

> A real-time chat app built with vanilla JavaScript, Vite, and Supabase — no custom backend server required.

WebTalk handles authentication, friend management, live presence, and rich media messaging inside a responsive, installable multi-panel interface. The client talks to Supabase directly, with Row Level Security policies deciding who can see and change what.

> [!WARNING]
> New account creation is currently disabled in the Supabase project. The app is operating in **sign-in-only mode** for existing users. The registration page and code remain in the repository for later re-enablement.

## Features

- **Authentication** — email/password and Google sign-in for existing users via Supabase Auth
- **Friend system** — send, accept, decline, cancel, and remove friend requests, with database constraints that prevent duplicate or self-directed requests
- **Real-time messaging** — messages, friend requests, and profile changes sync instantly through Supabase Realtime
- **Live presence** — see when a friend is currently online
- **Rich media sharing** — images (compressed client-side before upload), video, audio, and documents
- **Chat navigation** — open a conversation directly and use browser back/forward navigation
- **Account controls** — change your username, contact support, or request account deletion
- **Installable PWA** — offline-friendly caching via a service worker, with safe-area handling for mobile devices


## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (ES modules) |
| Build tool | Vite 8 (multi-page setup) |
| Backend | Supabase — Auth, Postgres, Realtime, Storage |
| UI | Bootstrap 5, Bootstrap Icons |
| Utilities | browser-image-compression |

## Project structure (will change soon due to the src revamp and bug fixing and optmization)

```text
.
├── index.html               # Login page
├── create.html               # Registration page
├── homePage.html            # Main app: chats / friends / settings tabs
├── src/
│   ├── homePage.js          # Messaging, friends, presence, uploads
│   ├── account/
│   │   ├── account.js       # Username changes, support, account deletion
│   │   ├── loginEmail.js
│   │   ├── loginGoogle.js
│   │   └── registerEmail.js
│   ├── config/
│   │   └── supabaseClient.js
│   └── fetchData/
│       ├── fetchUsers.js
│       └── friendLists.js
├── css/
├── public/
│   ├── images/favicon_io/
│   ├── site.webmanifest
│   └── sw.js                # Service worker
├── supabase/
│   ├── config.toml
│   └── migrations/          # Database schema
└── vite.config.js
```

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+
- A [Supabase](https://supabase.com) project

### 1. Clone and install

```bash
git clone https://github.com/Nova135710/Web-Talk.git
cd Web-Talk
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```


### 3. Run the app

```bash
npm run dev
```

Vite opens `index.html` by default. The app uses three entry pages: `index.html` (sign in), `create.html` (registration UI, currently unavailable while Supabase sign-ups are disabled), and `homePage.html` (the app itself, once signed in).

### 4. Build for production

```bash
npm run build
npm run preview
```


## gemeni google ai studio setup
```
npm install @google/genai
```

## commands to pull latest database scheme
```
npx supabase login                                    # one-time auth
npx supabase init                                      # one-time, creates supabase/ folder
npx supabase link --project-ref <your-project-ref>     # one-time, connects to your live project
npx supabase db pull --schema public,storage           # run again anytime you change RLS/schema
                                                        # via the dashboard and want it reflected git

npx supabase db dump --linked --schema public -f schema.sql

npx supabase db dump --linked --data-only --schema public -f data.sql

npx supabase db dump --linked --role-only -f roles.sql


```