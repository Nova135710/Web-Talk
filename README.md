<img src="public/images/favicon_io/android-chrome-512x512.png" alt="WebTalk logo" width="96">

# WebTalk 💬

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5-7952B3?logo=bootstrap&logoColor=white)](https://getbootstrap.com)

Webtalk is a website realtime chat app on web one on one chat with your friends that supports file hanlding like images and videos and even files like pdf upload as message and also uses supabase realtime tracking for friends online.


> [!WARNING]
> New account creation is currently disabled in the Supabase project. The app is operating in **sign-in-only mode** for existing users. The registration page and code remain in the repository for later re-enablement.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | CSS, JavaScript (ES modules) |
| Build tool | Vite 8 |
| Backend | Supabase — Auth, Postgres, Realtime, Storage |
| UI | Bootstrap 5, Bootstrap Icons |
| Utilities | browser-image-compression |

## Project structure

```
WebTalk/
├─ css/                         # Styling files
├─ dist/                        # Production ready version of the web
├─ images/                      # favicons and contains metadata of website to be installed and displayed natively
├─ node_modules/                # external libraries packages and tools
├─ public/                      # static files like favicons
├─ src/                         # main code of core functions of website
├─ supabase/                    # supabase migrations folder and sql commands
├─ .env.local                   # stores local of supabase db_url and anon key and gemeni api
├─ .gitignore                   # tells git which files and folder to ignore

├─ create.html                  # signup page
├─ homePage.html                #  homepage
├─ index.html                   #  login page
├─ forgot.html                  # asks user which email wants resetting password
├─ reset.html                   # reset password page setting a new one

├─ package-lock.json            # exact dependency tree versions for consisten installs
├─ package.json                 # project metadata, scripts and high level dependencies

├─ vercel.json                  # auto opens in browser upon npm run dev and defines the 3 html for prod build since multi page vite app
└─ vite.config.js               # cleans the url like /homePage instead of /homePage.html

src/                            
   ├─ account/                  
   │  ├─ checkBox.js            #
   │  ├─ loginEmail.js          #
   │  ├─ loginGoogle.js         #
   │  ├─ registerEmail.js       #
   │  └─ session.js             #
   ├─ analytics/                
   │  └─ vercel.js              #
   ├─ config/                   
   │  └─ supabaseClient.js      #
   ├─ pwa/                      
   │  └─ pwa.js                 #
   └─ homepage/                 
      ├─ main.js                #
      ├─ account/               #
      │  └─ settings.js         #
      ├─ auth/                  #
      │  └─ checkSessionHomePage.js #
      ├─ chat/                  
      │  ├─ chatPanel.js        #
      │  ├─ fileUpload.js       #
      │  ├─ messages.js         #
      │  └─ openChat.js         #
      ├─ friends/               
      │  ├─ fetchAllUsers.js    #
      │  ├─ fetchConnectedUsers.js #
      │  ├─ friendActions.js    #
      │  ├─ friendButtons.js    #
      │  └─ friendLoaders.js    #
      ├─ online_status/         
      │  └─ userStatus.js       #
      ├─ profile/               
      │  ├─ createProfile.js    #
      │  └─ loadProfile.js      #
      ├─ realtime/              
      │  ├─ channels.js         #
      │  └─ realTimeClean.js    #
      ├─ state/                 
      │  └─ appState.js         #
      └─ ui/                    
         ├─ friendLists.js      #
         ├─ popUp.js            #
         └─ tabs.js             #
```

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+
- A [Supabase](https://supabase.com) project

### 1. Clone and install

```bash
git clone https://github.com/Nova135710/Web-Talk.git

cd Web-Talk

npm install # installs all dependencies used
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co

VITE_SUPABASE_ANON_KEY=your-anon-key

VITE_GEMENI_API=your-gemeni-api
```

### 3. Build for production

```bash
npm run build
npm run preview
```

### 4. Run the app

```bash
npm run dev
```

## Commands to pull latest database scheme
```
npx supabase login                                    # one-time auth
npx supabase init                                      # one-time, creates supabase/ folder
npx supabase link --project-ref <your-project-ref>     # one-time, connects to your live project
npx supabase db pull --schema public,storage           # run again anytime you change RLS/schema

npx supabase db dump --linked --schema public -f schema.sql

npx supabase db dump --linked --data-only --schema public -f data.sql

npx supabase db dump --linked --role-only -f roles.sql
```