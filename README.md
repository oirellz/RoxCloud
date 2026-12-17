<div align="center">

# RoxCloud

**Your files. Your space. Anywhere.**

A lightweight cloud storage web application built with Vanilla JavaScript and Supabase.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

[Live Demo](https://roxcloud.vercel.app) · [Repository](https://github.com/oirellz/RoxCloud) · [Report an Issue](https://github.com/oirellz/RoxCloud/issues)

</div>

## Overview

RoxCloud is a personal cloud storage application inspired by Google Drive. It provides a browser-based workspace for uploading, organizing, accessing, and managing files without a dedicated application server.

The frontend uses HTML, CSS, and Vanilla JavaScript, while Supabase provides authentication, PostgreSQL, and object storage. The application is deployed on Vercel.

## Features

- **Authentication:** registration, login, logout, and password recovery.
- **File management:** multi-file uploads, downloads, renaming, moving, and deletion.
- **Folder management:** organize files into folders and subfolders.
- **File preview:** open supported files directly in the browser.
- **Workspace navigation:** My Drive, Recent, Starred, and Trash.
- **Search and sorting:** find and organize files efficiently.
- **Dashboard statistics:** file and folder counts and storage usage information.
- **Responsive interface:** designed for desktop and mobile browsers.
- **Private storage:** access controls and temporary signed URLs.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Authentication | Supabase Auth |
| Database | PostgreSQL via Supabase |
| Object storage | Supabase Storage |
| Hosting | Vercel |

## System Architecture

```mermaid
flowchart TD
    U[User] --> F[RoxCloud Web Interface]
    F --> A[Supabase Auth]
    F --> D[PostgreSQL Database]
    F --> S[Supabase Storage]
    A --> R[Authenticated Session]
    R --> F
    D --> P[Row Level Security]
    S --> Q[Storage Policies and Signed URLs]
```

The browser communicates with Supabase using its public client credentials. Database and storage policies enforce access restrictions independently of the frontend.

## Project Structure

```text
RoxCloud/
├── css/                   # Stylesheets
├── js/                    # Application logic and Supabase client
├── sql/                   # Database and storage setup
├── .gitignore
├── README.md
├── index.html             # Entry page
├── login.html             # Login
├── register.html          # Account registration
├── forgot-password.html   # Password recovery
├── reset-password.html    # Password reset
├── dashboard.html         # File management workspace
└── preview.html           # File preview
```

## Getting Started

### Prerequisites

- Git
- A modern web browser
- A static development server (such as VS Code Live Server)
- A Supabase account and project

### 1. Clone the repository

```bash
git clone https://github.com/oirellz/RoxCloud.git
cd RoxCloud
```

### 2. Configure Supabase

1. Create a project at [Supabase](https://supabase.com/dashboard).
2. Open the SQL Editor and execute `sql/setup.sql` in your own project.
3. Obtain your Project URL and publishable key (or legacy anon key).
4. Update the corresponding values in `js/supabase.js`:

```javascript
const SUPABASE_URL = 'https://YOUR_PROJECT_REF.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_PUBLISHABLE_KEY';
```

Never use a secret key or service role key in browser code. Review the SQL setup and access policies before using real data.

### 3. Configure authentication

In Supabase Authentication URL Configuration, set the Site URL to your development or production URL. Allow the relevant redirect URLs, including the password reset page.

Example development URL: `http://localhost:5500/reset-password.html`.

Configure email confirmation and a suitable SMTP provider for public registration and password recovery.

### 4. Run locally

Open the project in VS Code and launch `index.html` using Live Server. Alternatively, if Python is installed:

```bash
python -m http.server 5500
```

Visit [http://localhost:5500](http://localhost:5500). No frontend build step is required.

## Deployment

1. Import your GitHub repository into [Vercel](https://vercel.com/new).
2. Select **Other** as the framework preset.
3. Use the repository root and leave the build command empty for the static site.
4. Deploy the application.
5. Configure the production Site URL and allowed authentication redirects in Supabase.
6. Test authentication, file operations, and access policies on the deployed site.

Current deployment: **[roxcloud.vercel.app](https://roxcloud.vercel.app)**.

## Security

- Use a private `user-files` storage bucket.
- Keep Row Level Security enabled on user-owned database tables.
- Restrict storage operations to authorized user paths.
- Use temporary signed URLs for private file access.
- Keep privileged credentials out of source code and Git history.

Public client keys are not a substitute for correctly configured access policies. The deployment should be tested with separate accounts before storing sensitive data.

## Limitations

RoxCloud is a personal and educational project. Storage capacity, bandwidth, email delivery, and availability depend on the configured Supabase and Vercel plans. File previews depend on file format and browser support. The application has not been independently security-audited.

## Roadmap

- [ ] File sharing with configurable permissions
- [ ] Improved upload validation and abuse prevention
- [ ] File version history
- [ ] Expanded automated testing
- [ ] Improved accessibility and performance

## Author

Developed by [oirellz](https://github.com/oirellz).

---

<div align="center">
  <sub>Built with HTML, CSS, JavaScript, and Supabase.</sub>
</div>
