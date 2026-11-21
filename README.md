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
├─ images/                      # Favicons and contains metadata of website to be installed and displayed natively
├─ node_modules/                # External libraries packages and tools
├─ public/                      # Static files like favicons
├─ src/                         # Main code of core functions of website
├─ supabase/                    # Supabase migrations folder and sql commands
├─ .env.local                   # Stores local of supabase db_url and anon key and gemeni api
├─ .gitignore                   # Tells git which files and folder to ignore

├─ create.html                  # Signup page
├─ homePage.html                # Homepage
├─ index.html                   # Login page
├─ forgot.html                  # Asks user which email wants resetting password
├─ reset.html                   # Reset password page setting a new one

├─ package-lock.json            # Rxact dependency tree versions for consisten installs
├─ package.json                 # Project metadata, scripts and high level dependencies

├─ vercel.json                  # Auto opens in browser upon npm run dev and defines the 3 html for prod build since multi page vite app
└─ vite.config.js               # Cleans the url like /homePage instead of /homePage.html

src/                            
   ├─ account/                  
   │  ├─ forgotPasswordEmail.js # asks user what email needs resetting password and emails them link where to enter their new password
   │  ├─ loginEmail.js          # Login of regular email + password
   │  ├─ loginGoogle.js         # Logins/signups for google
   │  ├─ registerEmail.js       # Registers regular email + password
   │  ├─ resetPasswordEmail.js  # checks user link if valid then if user input is valid and both new password and confirmed match update the password and sign out so user manaully re login to re remember the new password
   │  └─ session.js             # Check existing session and go to homepage straight
   ├─ analytics/                
   │  └─ vercel.js              # Vercel analylitcs for data
   ├─ config/                   
   │  └─ supabaseClient.js      # Initialize the supabase client to send request to db
   └─ homepage/                 
      ├─ account/               
      │  └─ settings.js         # Account details like email and username, support feedback, deactive account, logout 
      ├─ auth/                  
      │  └─ checkSessionHomePage.js # checks the session again in homepage for validity and kicks out invalid session to login again
      ├─ chat/                  
      │  ├─ chatPanel.js        # Panel that controls the visibilty of chat tab like show & hide and even handle device change
      │  ├─ fileUpload.js       # Handles file upload of users
      │  ├─ messages.js         # Handles sending messages, displaying message and also checking if user about to receive message is active and long press hold delete message confirmation
      │  └─ openChat.js         # Opens chat by passing arguments(values) to functions(parameters)
      ├─ friends/               
      │  ├─ fetchAllUsers.js       # Grabs all users in the db
      │  ├─ fetchConnectedUsers.js # Grabs all connected users in the db
      │  ├─ friendActions.js       # actions for friend like send friendrequest handle actions like cancel it, accept it, decline it, unfriend it, even open message or chat with the friend
      │  ├─ friendButtons.js    # Adds an event listener to friends button and chat buttons
      │  └─ friendLoaders.js    # Main loader of friends, users and search functions
      ├─ online_status/         
      │  └─ userStatus.js       # Check if the current user is online/offline and notify them via showPopUp notif
      ├─ profile/               
      │  ├─ createProfile.js    # Creates the profile and adds into db if the user is firstimer
      │  └─ loadProfile.js      # Loads profile in the settings info
      ├─ realtime/              
      │  ├─ channels.js         # Main channels hanlding realtime changes
      │  └─ realTimeClean.js    # Cleanup function to stop receiving realtime changes
      ├─ state/                 
      │  └─ appState.js         # Control and hold the main values of the current user stats
      └─ ui/                    
         ├─ friendLists.js      # Displays friendList via DOM
         ├─ popUp.js            # PopUp display with DOM
         └─ tabs.js             # Switching tab mechanic of homepage
      ├─ main.js                # Starting commands and runs everything needed to start homepage
   └─ pwa/
         └─ pwa.js              # Loads the service worker and allows Progressive Web Apps (PWAs)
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