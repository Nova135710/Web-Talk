<img src="public/images/favicon_io/android-chrome-512x512.png" alt="WebTalk logo" width="96">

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

## Architecture

There's no custom API layer — WebTalk is a static frontend that talks to Supabase directly from the browser.

```text
Browser (Vanilla JS + Vite)
   │
   └── Supabase
        ├── Auth       → email/password + Google sign-in (existing users)
        ├── Postgres   → profiles, friends, messages, support requests
        ├── Realtime   → live messages, presence, friend & profile updates
        └── Storage    → chat media and documents (chat_files bucket)
```

Authentication controls access to user data, and Row Level Security policies on every table enforce ownership at the database level — a user can only read or change rows they're actually a party to.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (ES modules) |
| Build tool | Vite 8 (multi-page setup) |
| Backend | Supabase — Auth, Postgres, Realtime, Storage |
| UI | Bootstrap 5, Bootstrap Icons |
| Utilities | browser-image-compression |

## Project structure

```text
.
├── index.html                   # Login page
├── create.html                  # Registration page
├── homePage.html                # Main app: chats / friends / settings tabs
├── src/
│   ├── pages/                   # HTML entry points (one per HTML page)
│   │   ├── home.js              #   homePage.html boot & orchestration
│   │   ├── login.js             #   index.html wiring
│   │   └── register.js          #   create.html wiring
│   ├── core/                    # App-wide plumbing
│   │   ├── supabaseClient.js    #   Supabase client initialization
│   │   ├── analytics.js         #   Vercel analytics
│   │   ├── constants.js         #   URLs, bucket name, file limits
│   │   └── registerServiceWorker.js
│   ├── state/
│   │   └── appState.js          # Shared state object
│   ├── api/                     # Exclusive database & storage access
│   │   ├── profiles.js
│   │   ├── friends.js
│   │   ├── messages.js
│   │   ├── storage.js
│   │   ├── support.js
│   │   ├── realtime.js
│   │   └── presence.js
│   ├── ui/                      # Generic DOM helpers (no Supabase)
│   │   ├── popup.js             #   showPopUp alert utility
│   │   ├── tabs.js              #   Tab switching logic
│   │   └── responsive.js        #   Mobile layout & safe-area handling
│   └── features/                # Screen-based feature modules
│       ├── auth/                #   Auth logic & password toggles
│       │   ├── session.js
│       │   ├── loginEmail.js
│       │   ├── loginGoogle.js
│       │   ├── registerEmail.js
│       │   └── passwordToggle.js
│       ├── chat/                #   Chat list, composer, uploads & messages
│       │   ├── chat.js
│       │   ├── chatList.view.js
│       │   ├── messageList.js
│       │   ├── messageRenderers.js
│       │   ├── composer.js
│       │   └── uploads.js
│       ├── friends/             #   Friends lists & request handling
│       │   ├── friends.js
│       │   └── friends.view.js
│       └── settings/            #   Settings panel & account actions
│           └── settings.js
├── css/
├── public/
│   ├── images/favicon_io/
│   ├── site.webmanifest
│   └── sw.js                    # Service worker
├── supabase/
│   ├── config.toml
│   └── migrations/              # Database schema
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

> [!WARNING]
> Never commit `.env.local` or any file containing real credentials — it's already covered by `.gitignore`.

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

## Supabase setup

> [!IMPORTANT]
> WebTalk has no backend of its own — it won't run until your Supabase project has the schema, auth providers, and storage bucket below in place.

The SQL under `supabase/migrations/` defines the full schema and can be applied with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), or recreated by hand.

**Database tables**

| Table | Purpose |
| --- | --- |
| `profiles` | User profile info — `email`, `username`, `status` (used to disable an account) |
| `friends` | Friend relationships — `user_id`, `friend_id`, `status` (`pending` / `accepted` / `rejected` / `blocked`) |
| `messages` | Chat messages and file metadata, keyed by `conversation_id` |
| `support` | Messages submitted through **Contact Support** |
| `account deletion requests` | Requests submitted through **Request Account Deletion** |

All tables have Row Level Security enabled, and `friends` has unique constraints that block duplicate active relationships and self-friending at the database level.

**Authentication** — enable the providers your deployment should support in the Supabase dashboard. This project is currently configured for existing-user sign-in only: keep new-user sign-ups disabled until registration is intentionally re-enabled. Email/password sign-in and the Google OAuth flow are implemented; Google sign-in also requires the Google provider and redirect URLs to be configured in Supabase.

**Realtime** — enable it for the `profiles`, `friends`, and `messages` tables so the UI updates instantly instead of polling. Live presence (the online/offline indicator) works automatically once Realtime is enabled on the project.

**Storage** — create a private bucket named `chat_files`. Uploaded media is served through short-lived signed URLs rather than public links.

## Messaging & file limits

Besides images, video, and audio, WebTalk accepts PDFs, Office documents, plain text, and Apple iWork files.

| Type | Limit |
| --- | --- |
| Images | 20 MB raw, compressed client-side before upload |
| Video | 25 MB |
| Audio & documents | 15 MB |

Executable and script files (`.exe`, `.bat`, `.cmd`, `.sh`, `.msi`, `.com`, `.scr`, `.vbs`) are rejected before upload. Signed URLs expire after an hour, and long-pressing your own message deletes it, including the underlying file in storage.

## PWA

The canonical service worker is `public/sw.js`. Vite serves it at
`/sw.js`, which is registered by `index.html`, `create.html`, and
`homePage.html`.

The service worker uses a versioned, network-first cache:

- HTML, CSS, JavaScript, fonts, and images are cached for the application shell.
- Online requests receive updated files first.
- Old cache versions are removed during activation.
- Supabase data, private messages, and signed file URLs are not cached.

### Test PWA behavior

1. Run `npm run build`.
2. Run `npm run preview`.
3. Open the preview URL while online.
4. Refresh once while online.
5. Open DevTools > Application > Cache Storage.
6. Confirm the current `webtalk-v8` cache contains the generated shell assets.
7. Switch DevTools Network to Offline.
8. Refresh and confirm the styled shell still loads.
9. Confirm live Supabase data is unavailable without redirecting to login.
10. Change `CACHE_NAME` to a new version, reload online, and confirm the old cache is deleted.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local dev server |
| `npm run build` | Build production assets |
| `npm run preview` | Preview the production build locally |

## Planned work

The following items are intentionally documented as future work and are tracked in the repository's Issues tab:

- [Improve chat URLs and browser back/forward navigation](https://github.com/Nova135710/Web-Talk/issues/26)
- [Add unique friend codes for finding users](https://github.com/Nova135710/Web-Talk/issues/23)
- [Clean up realtime subscriptions when changing chats](https://github.com/Nova135710/Web-Talk/issues/22)
- [Load chat messages in small pages](https://github.com/Nova135710/Web-Talk/issues/21)

These are not promises that the work is already complete. The issue descriptions contain the current goals, acceptance criteria, and implementation notes.

## Acknowledgments

- [Supabase](https://supabase.com) — authentication, database, realtime, and storage backend
- [Vite](https://vitejs.dev) — build tooling and dev server
- [Bootstrap](https://getbootstrap.com) — UI components and icons
- [browser-image-compression](https://github.com/Donaldcwl/browser-image-compression) — client-side image compression before upload