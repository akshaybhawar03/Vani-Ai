# Vaani — Setup Guide (Hinglish)

Vaani ek AI voice agent hai. Browser me mic se baat karta hai, khud jawab deta hai,
aur call khatam hone pe transcript se **lead** nikaal ke save kar deta hai —
naam, zaroorat, budget, follow-up date, sab.

Teen tarah ki call:

| Mode | Kab use karo |
|---|---|
| **Inbound** | customer ka call — receptionist ki tarah uthata hai, appointment/enquiry note karta hai |
| **Outbound** | aap customer ko call kar rahe ho — chhoti pitch, phir interest check |
| **Reminder** | follow-up / appointment reminder call |

Language: Hindi, Hinglish, Marathi, Gujarati, Tamil, Telugu, Kannada, Malayalam,
Bengali, Punjabi, Urdu, Odia + English/Spanish/Arabic/French/German/Portuguese/Indonesian.
**Auto** rakho to jis language me customer bole, usi me jawab jaayega.

---

## 1. Setup — 10 minute (kharcha ₹0)

1. **Groq key lo** (agent ka dimaag). [console.groq.com/keys](https://console.groq.com/keys)
   pe sign in karo → *Create API Key* → copy. Card ki zaroorat nahi, free tier kaafi hai.

2. **.env.local banao** — project folder me `.env.example` ko copy karke naam `.env.local` rakho,
   phir key paste karo:
   ```
   GROQ_API_KEY=gsk_yahan_apni_key
   APP_ACCESS_CODE=koiBhiPassword123
   ```

3. **Install aur chalao:**
   ```bash
   npm install
   npm run dev
   ```
   Browser me [localhost:3000](http://localhost:3000) kholo.

4. **🎧 Headphones lagao.** Ye optional nahi hai — speaker pe agent apni hi awaaz
   sun leta hai aur khud se baat karne lagta hai (echo loop).

Chrome ya Edge use karo. Safari/Firefox me browser ki speech recognition
theek se nahi chalti — waha "Better Hindi (Whisper)" toggle on kar lo.

---

## 2. Dashboard ka tour

**Left column (Call setup)** — yahi Vaani ka asli jaadu hai. Business dropdown badlo,
aur agent ka poora dimaag badal jaata hai: naam, services, sawaal, goal. Language aur
call type bhi yahi se. Call chalte waqt ye lock ho jaata hai.

**🎙️ Call tab** — orb batata hai kya ho raha hai (👂 sun raha, 💭 soch raha, 🗣️ bol raha),
neeche live transcript. Mic na chale to "type karke bhejo" se bhi test kar sakte ho.
"Call khatam + lead save" dabate ho to AI transcript padhta hai aur lead card banata hai.

**📋 Leads tab** — har call ka nateeja. Status badlo (new → contacted → won/lost),
"detail" pe click karke poora transcript padho, **⬇ CSV** se Excel me le jao.

**⏰ Reminders tab** — call me agar "somvaar ko call karna" jaisi baat hui, to reminder
khud ban jaata hai. "📞 Ab call karo" dabao — Call tab reminder mode me khul jaayega,
detail pehle se bhari hui.

**🧭 Help tab** — Groq key lagi hai ya nahi, taala laga hai ya nahi, kharcha — sab live status.

---

## 3. Client ko demo kaise do (yahi deal banata hai)

Feature list na batao. Unhe khud baat karwao:

1. Left dropdown me **unka business type** chuno (clinic, restaurant, salon, coaching, real estate).
2. Language **Auto**, mode **Inbound**.
3. Unko headphones do aur bolo: *"aap apne customer ban ke baat kar ke dekhiye"*.
4. Call khatam karo → **Leads tab** kholo → dikhao ki AI ne khud naam, zaroorat aur
   follow-up nikaal liya.

Step 4 wo moment hai jahan client samajhta hai ki ye toy nahi hai. Isse pehle
kuch bechne ki koshish mat karo.

Pitch ek line me: *"aapke missed calls ka paisa wapas — jo call aap nahi uthate,
wo Vaani uthata hai, detail leta hai, aur aapko WhatsApp/dashboard pe de deta hai."*

---

## 4. Kharcha — saaf saaf

**Phase 1: browser demo (jo aap ab chala rahe ho)**

| Cheez | Kya use hota hai | Mahine ka kharcha |
|---|---|---|
| Agent ka dimaag (LLM) | Groq free tier | ₹0 |
| Sunna (STT) | Browser Web Speech + Groq Whisper | ₹0 |
| Bolna (TTS) | Browser ki awaaz | ₹0 |
| Hosting | Vercel Hobby | ₹0 |
| Lead storage | Memory / Firebase free tier | ₹0 |
| **Total** | | **₹0** |

**Phase 2: asli phone number (jab client mil jaaye)**

| Cheez | Kharcha | Note |
|---|---|---|
| Plivo Mumbai landline (022), voice-only | ~₹200/month + 18% GST ≈ **₹236** | recurring, har mahine |
| Outbound call | ~₹0.80–1.5 / minute | jitni baat, utna paisa |
| Plivo trial upgrade | trial me sirf verified number pe call jaati hai | pehle top-up karna padega |
| Sarvam TTS (natural Indian awaaz) | ~₹30 / 10,000 characters | code me wired hai — bas key daalni hai (section 4A) |
| DLT registration | portal pe entity + header + template | Jio/Airtel/Vi ke DLT portal se |

Matlab: ek client ke bina Phase 2 me paisa lagane ki koi zaroorat nahi.
Browser demo se client laao, phir number lo.

**Client se kya charge karo** (reference, aapka market aapko better pata hai):
setup ₹15,000–40,000 one-time + ₹3,000–8,000/month maintenance. Aapki lagat
₹236 + call minutes hai — margin achha hai. Agar client apna number/DLT khud le,
to aapki recurring lagat lagbhag ₹0 ho jaati hai.

---

## 4A. Awaaz robot jaisi lag rahi hai? (pehle ₹0 wale 3 kaam karo)

Awaaz "AI jaisi" lagne ki teen alag wajah hoti hain. Code do theek kar chuka hai,
teesri aapke laptop pe hai:

**1. Windows ki purani awaaz (sabse badi wajah).** "Microsoft Hemant" jaisi purani
offline awaaz 2010 ki technology hai. Edge me *Natural* (neural) Hindi awaaz hoti
hai jo asli insaan jaisi lagti hai.

- **Chrome ki jagah Edge me app kholo** — sabse jaldi asar isse dikhta hai.
- Windows → Settings → Time & language → Speech → *Add voices* → Hindi.
- Call panel me neeche likha rehta hai kaunsi awaaz mili: *Natural (neural)*
  matlab sahi awaaz mil gayi, *Purani offline voice* matlab Edge try karo.

**2. Likha hua text jaisa ka waisa bolna.** "Rs 8,000" ko voice "आर एस आठ हज़ार"
bolti thi, "10:30" ko "das colon tees". Ab `lib/speechify.js` isko pehle insaan
wale roop me badalta hai — "aath hazaar rupaye", "saadhe das baje", "dhai hazaar",
phone number ek-ek digit. Ye apne aap chalta hai, kuch karna nahi hai.

**3. Ek saans me poora paragraph.** Ab agent sentence-by-sentence bolta hai, beech
me chhota saans leta hai, sawaal pe awaaz halki upar jaati hai, aur speed 0.98 pe
hai. Ye bhi apne aap.

**Iske baad bhi aur natural chahiye? (paise wala option)**

Sarvam AI ki Indian awaaz sabse natural hai — ~₹30 / 10,000 characters
(matlab ek demo call ~₹0.50). `.env.local` me itna hi likhna hai:

```
SARVAM_API_KEY=sk_xxxxxxxxxxxxxxxx
```

Server restart karo, bas. Code me kuch nahi badalna.

- Key **nahi** hai → app ek baar check karta hai, "off" yaad rakh leta hai, aur
  chupchaap browser ki free awaaz use karta hai. Kuch nahi tootta.
- Key hai par Sarvam fail ho gaya → call rukti nahi, wahi browser awaaz chal jaati hai.
- Setup tab me "Natural awaaz: ON/OFF" dikhta hai.

Salaah: client ko demo ₹0 wali browser awaaz pe hi do. Paisa dene ke baad Sarvam on karo.

---

## 5. Vercel pe deploy

1. Code GitHub pe push karo → Vercel me *Add New → Project → Import*.
2. Vercel me **Settings → Environment Variables**:
   - `GROQ_API_KEY` (zaroori)
   - `APP_ACCESS_CODE` (zaroori — iske bina app khula rahega)
   - `ALLOW_PUBLIC_DEMO=false`
3. Deploy. URL khulega → `/login` pe access code maangega.

### ⚠️ Taala zaroori kyun hai

`/api/chat` aapki Groq key se chalta hai. Agar app khula chhoda, to jo bhi URL
jaanta hai wo aapka free quota jala sakta hai (free tier: ~30 request/minute,
~14,400 request/din). `APP_ACCESS_CODE` set karo — cookie me password nahi,
uska SHA-256 hash jaata hai, aur cookie httpOnly hai.

Ek baat jaan lo: request count se pehle **token/minute** wala limit lagta hai
(70B model pe ~12,000 token/minute). Hamara system prompt hi ~1,400 token ka hai,
matlab ek minute me lagbhag 6-8 baar hi jawab aa sakta hai. Normal baat-cheet me
ye kaafi hai, par lagataar demo dete waqt `429` aaye to left me **"Fast model (8B)"**
on kar lo — usse limit alag hai aur jawab bhi turant aata hai.

Client ko demo dete waqt taala hataana ho to `ALLOW_PUBLIC_DEMO=true`, **aur demo ke
baad wapas `false`**. Help tab me laal warning dikhta rahega jab app khula ho.

Logout: Help tab me neeche "🔓 Logout" button.

---

## 6. Leads permanent karna (optional, phir bhi ₹0)

Default me leads server ki memory me hain. Vercel ka function thodi der baad so jaata hai
aur data udd jaata hai — isliye Leads tab me **CSV export** diya hai.

Permanent chahiye to Firestore laga do (aapke Lead Engine project ka wahi Firebase
reuse kar sakte ho):

```bash
npm install firebase-admin
```

`.env.local` me:
```
FIREBASE_PROJECT_ID=...
FIREBASE_CLIENT_EMAIL=...
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

Private key ke `\n` ko todna nahi — code khud real newline me badal deta hai.
Ye #1 deploy galti hai. Sahi laga to header me `storage: firestore` (hara) dikhega.

---

## 7. Asli phone calls — pehle kanoon padho

Browser demo me koi kanooni jhanjhat nahi (aap khud se baat kar rahe ho).
Asli phone calls me India me ye cheezein lagti hain:

- **DLT registration** — Jio/Airtel/Vi ke DLT portal pe entity register, phir header
  (sender ID) aur template approve karwana. Ab aapke paas Udyam certificate hai,
  isse ye kaam ho jaata hai.
- **DND** — DND pe registered number pe promotional call karna violation hai. Jurmana lagta hai.
- **Consent** — jise call kar rahe ho usne permission di ho. Kharida hua random data nahi.
- **AI disclosure** — call ke shuru me hi batana ki ye AI assistant hai, insaan nahi.
  Code me ye pehle se hai (`lib/telephony.js` → `buildAnswerXml`) — **use hatana mat**.

Isliye safe raasta: **demo se client laao**, aur asli calling client ke apne
consent wale customers pe, client ke DLT header se karo. Compliance client ke naam pe
hoti hai, aap sirf tech chalate ho.

### Telephony on karna

`.env.local` me:
```
TELEPHONY_PROVIDER=plivo
TELEPHONY_COMPLIANCE_CONFIRMED=false     # <- upar ka sab ho jaaye tab true
PLIVO_AUTH_ID=...
PLIVO_AUTH_TOKEN=...
PLIVO_PHONE_NUMBER=+912264232000
PUBLIC_BASE_URL=https://aapka-app.vercel.app
```

Do taale hain: token bharne se call nahi lagti, `TELEPHONY_COMPLIANCE_CONFIRMED=true`
bhi karna padta hai. Ye jaan-boojh ke hai — galti se ek button dab jaaye aur
jurmana lag jaaye, ye nahi hona chahiye.

Abhi telephony **stub** hai: call uthti hai, AI disclosure bolti hai, aur
"detail note kar li, WhatsApp karenge" bol ke kat jaati hai. Poora live
two-way phone call (Plivo Audio Streams → Groq → TTS wapas) Phase 2 ka kaam hai,
aur wo tab banega jab pehla paying client aa jaaye.

---

## 8. Kuch gadbad ho to

| Dikkat | Wajah / ilaaj |
|---|---|
| Agent khud se baat karne lagta hai | Headphones nahi lage. Speaker pe apni awaaz sun raha hai. |
| "Groq key nahi lagi" | `.env.local` me `GROQ_API_KEY` nahi hai, ya server restart nahi kiya. |
| Kuch bola par kuch aur samjha | "Better Hindi (Whisper)" toggle on karo. Thoda slow, par accurate. |
| Agent bahut jaldi beech me bol deta hai | Left me silence slider badhao (1.5–2s). |
| Agent bahut lamba bolta hai | Aisa nahi hona chahiye — reply 3 sentence pe cap hai. Model badal ke dekho. |
| Beech me bolne pe chup nahi hota | "Barge-in" toggle on hai? Whisper mode me barge-in kaam nahi karta. |
| Awaaz robot jaisi lagti hai | Edge me kholo (Natural Hindi voice). Poora ilaaj section 4A me. |
| Jawab slow aa raha hai | "Fast model (8B)" on karo. |
| `model_not_found` / `Groq error 404` | Groq ne wo model band kar diya. Code khud agla model try kar leta hai — par agar `.env.local` me `GROQ_MODEL` likha hai to usko khaali kar do. Help tab me chaalu models ki list dikhti hai. |
| `429` / "thodi der ruko" | Groq free tier rate limit. 30-60 second ruko. |
| Leads gayab ho gaye | Memory mode tha. CSV export karo, ya Firestore laga do. |
| `/login` loop | Cookie block ho rahi hai (incognito/third-party cookie setting). |
| Mic permission popup nahi aaya | Site HTTPS pe honi chahiye — ya localhost. |

---

## 9. File map (kaunsa kaam kahan hai)

```
app/page.js               dashboard — settings state + tabs (call hook yahin rehta hai)
app/components/           SettingsCard, CallPanel, LeadsPanel, RemindersPanel, SetupPanel
app/api/chat/route.js     Groq — reply banana + transcript se lead nikalna
app/api/stt/route.js      Groq Whisper — audio se text
app/api/tts/route.js      Sarvam natural awaaz (OPTIONAL — key na ho to browser awaaz)
app/api/leads/route.js    leads + reminders (memory ya Firestore)
app/api/telephony/route.js  status + provider webhook (answer XML)
app/api/gate/route.js     login / logout
app/login/page.js         access code ka page
middleware.js             taala — bina cookie ke API 401
lib/agent.js              system prompt — agent ka behaviour aur brevity rules
lib/languages.js          20 language, greeting, voice picking + voice quality ranking
lib/speechify.js          likha hua text -> bola jaane wala text (number, time, paise)
lib/voice.js              mic + speaker engine (Web Speech / MediaRecorder + VAD)
lib/useVaaniCall.js       poora call loop — sunna → sochna → bolna → lead save
lib/telephony.js          browser | plivo | exotel adapter + AI disclosure XML
lib/gate.js               access code hashing
config/business.js        business profiles — naya client yahan add karo
```

**Naya client add karna:** `config/business.js` kholo, ek entry copy karke naam,
services, sawaal aur goal badal do. Bas — dropdown me apne aap aa jaayega.





