## Installation & Quick Start

CodeHype runs locally using **PHP 8+** and the included development server. It works best in a Chromium-based browser (**Chrome**, **Edge**, or **Brave**) so it can read and save files directly to your local folders. Other browsers can open folders in read-only mode. The app is already built, so you do not need Node.js or an `npm install` step just to run it.

Choose your operating system below and paste the commands into your terminal.

---

### macOS (via Homebrew)

Open **Terminal** (`Cmd + Space`, type `Terminal`, press **Enter**):

1. **Install Homebrew** *(skip if you already have `brew`)*:
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
   *(If prompted at the end of installation, run the two commands shown in your terminal to add Homebrew to your `PATH`.)*

2. **Install Git, PHP, and Ollama:**
   ```bash
   brew install git php ollama
   ```

3. **Download and start CodeHype:**
   ```bash
   git clone https://github.com/pacificpelican/code-hype.git
   cd code-hype
   php -S localhost:8000 router.php
   ```
   Open **http://localhost:8000** in Chrome, Edge, or Brave.

4. *(Optional)* **Enable the Local AI Assistant:**
   Open a **second** Terminal tab (`Cmd + T`) and start Ollama with browser access enabled:
   ```bash
   OLLAMA_ORIGINS="http://localhost:8000" ollama serve
   ```
   In a **third** tab, download a starter coding model and click **↻** in CodeHype's AI panel:
   ```bash
   ollama pull qwen2.5-coder:7b
   ```

---

### Windows (via Chocolatey)

Right-click the **Start** button and select **Terminal (Admin)** or **PowerShell (Admin)**:

1. **Install Chocolatey** *(skip if you already have `choco`)*:
   ```powershell
   Set-ExecutionPolicy Bypass -Scope Process -Force; [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072; iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
   ```

2. **Install Git, PHP, and Ollama:**
   ```powershell
   choco install git php ollama -y
   ```
   *Close and reopen PowerShell (a regular, non-admin window is fine now) so Windows loads the new commands.*

3. **Download and start CodeHype:**
   ```powershell
   git clone https://github.com/pacificpelican/code-hype.git
   cd code-hype
   php -S localhost:8000 router.php
   ```
   Open **http://localhost:8000** in Chrome, Edge, or Brave.

4. *(Optional)* **Enable the Local AI Assistant:**
   Download a starter coding model:
   ```powershell
   ollama pull qwen2.5-coder:7b
   ```
   If CodeHype reports that browser access to Ollama is blocked, add only its local origin:
   ```powershell
   [Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "http://localhost:8000", "User")
   ```
   Quit and reopen **Ollama** from the system tray or Start menu so it picks up the saved environment variable, then click **↻** in CodeHype's AI panel. `OLLAMA_ORIGINS` grants browser access only to the listed origin; it does not expose Ollama's server to the network. Changing `OLLAMA_HOST` would be different and is not needed here.

---

### Ubuntu / Debian (via `apt`)

Open **Terminal** (`Ctrl + Alt + T`):

1. **Install Git, PHP, and curl:**
   ```bash
   sudo apt update && sudo apt install -y git php-cli curl
   ```

2. **Download and start CodeHype:**
   ```bash
   git clone https://github.com/pacificpelican/code-hype.git
   cd code-hype
   php -S localhost:8000 router.php
   ```
   Open **http://localhost:8000** in Chrome, Chromium, or Brave.

3. *(Optional)* **Enable the Local AI Assistant:**
   Open a **second** Terminal tab (`Ctrl + Shift + T`), install Ollama, configure browser access, and download a coding model:
   ```bash
   curl -fsSL https://ollama.com/install.sh | sh
   sudo mkdir -p /etc/systemd/system/ollama.service.d
   printf '[Service]\nEnvironment="OLLAMA_ORIGINS=http://localhost:8000"\n' | sudo tee /etc/systemd/system/ollama.service.d/override.conf
   sudo systemctl daemon-reload && sudo systemctl restart ollama
   ollama pull qwen2.5-coder:7b
   ```

---

### Running CodeHype Later & Updating

To start CodeHype again after closing your terminal, open your terminal and run:
```bash
cd code-hype
php -S localhost:8000 router.php
```

To update to the latest version:
```bash
cd code-hype
git pull
```
