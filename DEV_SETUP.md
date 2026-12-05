# FleetTrack Dev Setup

## Running Driver Mobile App (Flutter) from WSL with Windows Emulator

### Prerequisites
- Android emulator running on Windows
- Flutter installed in WSL
- NestJS backend running in WSL on port 3001

---

### Step 1: Start the Android Emulator (Windows)
Open the emulator from Android Studio on Windows, or start it manually.

---

### Step 2: Connect WSL adb to Windows Emulator

Find the Windows host IP from WSL:
```bash
cat /etc/resolv.conf | grep nameserver | awk '{print $2}'
# Usually: 172.19.160.1
```

Connect adb:
```bash
adb connect 172.19.160.1:5555
```

> On the emulator screen, click **"Allow"** when it asks to authorize USB debugging.

Verify connection:
```bash
adb devices
# Should show: 172.19.160.1:5555  device
```

---

### Step 3: Forward Backend Port (PowerShell as Admin on Windows)

The backend runs on WSL port 3001. The emulator can't reach it directly, so forward it through Windows:

```powershell
netsh interface portproxy add v4tov4 listenport=3001 listenaddress=0.0.0.0 connectport=3001 connectaddress=172.19.160.1
```

> Run this once — it persists until you remove it or restart Windows.

To remove the rule later:
```powershell
netsh interface portproxy delete v4tov4 listenport=3001 listenaddress=0.0.0.0
```

---

### Step 4: Start the Backend (WSL)

```bash
cd ~/projects/fleettrack/apps/backend
npm run start:dev
```

Backend runs at `http://localhost:3001/api/v1`

---

### Step 5: Run the Flutter App (WSL)

```bash
cd ~/projects/fleettrack/apps/driver-mobile
flutter run -d 172.19.160.1:5555
```

---

## Ports Reference

| Service        | Port | Location |
|----------------|------|----------|
| NestJS Backend | 3001 | WSL      |
| Next.js Admin  | 3000 | WSL      |

## Flutter App API Config

File: `lib/core/constants/app_constants.dart`

The app calls `http://10.0.2.2:3001/api/v1` by default.
- `10.0.2.2` = Windows host IP as seen from Android emulator
- Port 3001 is forwarded from Windows → WSL backend

---

## Troubleshooting

**`adb devices` shows `unauthorized`**
→ Look at the emulator screen and click "Allow" on the authorization popup.

**`flutter run` builds for Linux instead of Android**
→ Specify the device: `flutter run -d 172.19.160.1:5555`

**Connection refused on adb connect**
→ Make sure the emulator is fully loaded before connecting.

**404 errors in app**
→ Check the backend is running: `curl http://localhost:3001/api/v1`
→ Verify port forwarding rule is active in PowerShell: `netsh interface portproxy show all`
