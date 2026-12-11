/* =========================================================
   PEARLY TRACKING — LIVE FIREBASE AUTH + FIRESTORE BACKEND
   Project: pearly-tracking
   ========================================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  onAuthStateChanged,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBtEgXNGdz3rXfr9J-Y-nY8Xh4wP2WbyvQ",
  authDomain: "pearly-tracking.firebaseapp.com",
  projectId: "pearly-tracking",
  storageBucket: "pearly-tracking.firebasestorage.app",
  messagingSenderId: "495323665936",
  appId: "1:495323665936:web:8eeb6b61f5208a6bfddc95",
  measurementId: "G-BKSLSZEL8B"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

/* =========================================================
   APP STATE
   ========================================================= */
let currentUser = null;
let currentUid = null;
let pendingGoogleUser = null;
let regStep = 1;
let generatedOtp = null;
let isEntryFilling = false;

let resolveInitialAuth;
const initialAuthReady = new Promise((resolve) => {
  resolveInitialAuth = resolve;
});
let initialAuthHandled = false;

onAuthStateChanged(auth, (firebaseUser) => {
  if (!initialAuthHandled) {
    initialAuthHandled = true;
    resolveInitialAuth(firebaseUser);
  }
});

/* =========================================================
   CLOUD FIRESTORE HELPERS
   ========================================================= */
function setSyncIndicator(state) {
  const pill = document.getElementById("sync-status");
  const text = document.getElementById("sync-text");
  if (!pill || !text) return;

  if (state === "saving") {
    pill.classList.add("syncing");
    text.textContent = "Saving...";
  } else if (state === "error") {
    pill.classList.add("syncing");
    text.textContent = "Sync Retry Needed";
  } else {
    pill.classList.remove("syncing");
    text.textContent = "Cloud Synced";
  }
}

async function loadUserFromCloud(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

async function saveUserToCloud(uid, data) {
  setSyncIndicator("saving");
  try {
    const payload = {
      ...data,
      updatedAt: new Date().toISOString()
    };
    await setDoc(doc(db, "users", uid), payload);
    setSyncIndicator("synced");
    return true;
  } catch (err) {
    console.error("Firestore save failed:", err);
    setSyncIndicator("error");
    showToast(friendlyFirebaseError(err));
    return false;
  }
}

function friendlyFirebaseError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/email-already-in-use":
      return "That email is already registered. Try logging in instead.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before finishing.";
    case "auth/popup-blocked":
      return "Browser blocked the Google popup. Allow popups for localhost.";
    case "auth/unauthorized-domain":
      return "Domain not authorized. Open via http://localhost:8000 (not file:///).";
    case "auth/operation-not-allowed":
      return "Enable Email/Password & Google in Firebase Console -> Authentication -> Sign-in method.";
    case "permission-denied":
      return "Firestore permission denied. Publish the Firestore Rules in Firebase Console.";
    default:
      return err?.message || "Something went wrong talking to Firebase.";
  }
}

/* =========================================================
   UTILITY HELPERS
   ========================================================= */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseFormattedNumber(value) {
  const cleaned = String(value || "").replace(/[^\d.]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatMoney(amount, currency = "LKR") {
  const safeNum = Number(amount) || 0;
  return `${currency} ${safeNum.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function attachCommaFormatting() {
  document.querySelectorAll(".comma-input").forEach((input) => {
    input.addEventListener("input", (e) => {
      const raw = e.target.value.replace(/[^\d]/g, "");
      if (!raw) {
        e.target.value = "";
        return;
      }
      e.target.value = Number(raw).toLocaleString("en-US");
    });
  });
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3800);
}

/* =========================================================
   PEARL WATER-FILL ENTRY & TRANSITION ANIMATIONS
   ========================================================= */
async function runEntryPearlAnimation() {
  if (isEntryFilling) return;
  isEntryFilling = true;

  const pearlBtn = document.getElementById("entry-pearl-btn");
  const water = document.getElementById("entry-water");
  const percentEl = document.getElementById("entry-percent");
  const statusEl = document.getElementById("entry-status");
  const entryLoader = document.getElementById("entry-loader");
  const appContainer = document.getElementById("app-container");

  statusEl.textContent = "Filling pearl...";

  const milestones = [18, 38, 60, 82, 100];
  for (const pct of milestones) {
    const yOffset = pct === 100 ? -6 : 100 - pct;
    water.style.transform = `translateY(${yOffset}%)`;
    percentEl.textContent = `${pct}%`;
    await wait(300);
  }

  pearlBtn.classList.add("filled");
  statusEl.textContent = "Checking your Pearly Vault...";

  const firebaseUser = await initialAuthReady;
  let loadedProfile = null;

  if (firebaseUser) {
    try {
      loadedProfile = await loadUserFromCloud(firebaseUser.uid);
    } catch (err) {
      console.error("Failed loading profile on boot:", err);
      showToast(friendlyFirebaseError(err));
    }
  }

  statusEl.textContent = loadedProfile
    ? `Welcome back, ${loadedProfile.name}`
    : "Welcome to Pearly Tracking";
  await wait(550);

  entryLoader.classList.add("fade-out");
  await wait(520);

  entryLoader.classList.add("hidden");
  appContainer.classList.remove("hidden");

  if (firebaseUser && loadedProfile) {
    currentUid = firebaseUser.uid;
    currentUser = loadedProfile;
    showView("dashboard");
    renderDashboard();
  } else if (firebaseUser && !loadedProfile) {
    // User authenticated (e.g. via Google) but never finished onboarding
    startOnboardingForGoogleUser(firebaseUser);
    showView("register");
  } else {
    showView("welcome");
  }
}

async function pearlTransition(label, callback) {
  const overlay = document.getElementById("transition-overlay");
  const water = document.getElementById("trans-water");
  const labelEl = document.getElementById("trans-label");

  labelEl.textContent = label || "Loading...";
  water.style.transition = "none";
  water.style.transform = "translateY(106%)";
  overlay.classList.remove("hidden", "fade-out");

  void water.offsetWidth;
  water.style.transition = "transform 0.55s cubic-bezier(0.25, 0.8, 0.25, 1)";

  await wait(80);
  water.style.transform = "translateY(42%)";
  await wait(340);
  water.style.transform = "translateY(-6%)";
  await wait(460);

  if (typeof callback === "function") {
    await callback();
  }

  await wait(220);
  overlay.classList.add("fade-out");
  await wait(440);
  overlay.classList.add("hidden");
}

function showView(viewName) {
  document.querySelectorAll(".view").forEach((el) => el.classList.add("hidden"));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove("hidden");
}

/* =========================================================
   REAL FIREBASE GOOGLE SIGN-IN
   ========================================================= */
function startOnboardingForGoogleUser(firebaseUser) {
  resetRegistration();
  pendingGoogleUser = firebaseUser;

  document.getElementById("reg-name").value = firebaseUser.displayName || "";
  document.getElementById("reg-email").value = firebaseUser.email || "";
  document.getElementById("reg-email").disabled = true;
  document.getElementById("reg-password-field").classList.add("hidden");
  document.getElementById("btn-reg-google").classList.add("hidden");
  document.getElementById("reg-manual-divider").classList.add("hidden");
  document.getElementById("google-linked-email").textContent = firebaseUser.email || "";
  document.getElementById("google-linked-banner").classList.remove("hidden");
}

async function handleGoogleAuth(mode) {
  try {
    let fbUser;

    if (isRunningInAndroidApk()) {
      const nativeAuth = window.Capacitor?.Plugins?.FirebaseAuthentication;
      if (!nativeAuth) {
        showToast("Native Google Sign-In plugin is not loaded in this APK build.");
        return;
      }

      // 1. Open native Android Google account sheet
      const nativeResult = await nativeAuth.signInWithGoogle();
      const idToken = nativeResult?.credential?.idToken;
      if (!idToken) {
        showToast("Google sign-in did not return an ID token.");
        return;
      }

      // 2. Sign into Firebase JS SDK so Firestore & session memory stay synced
      const credential = GoogleAuthProvider.credential(idToken);
      const userCred = await signInWithCredential(auth, credential);
      fbUser = userCred.user;
    } else {
      const result = await signInWithPopup(auth, googleProvider);
      fbUser = result.user;
    }

    const existingProfile = await loadUserFromCloud(fbUser.uid);

    if (existingProfile) {
      await pearlTransition("Unlocking your cloud vault...", () => {
        currentUid = fbUser.uid;
        currentUser = existingProfile;
        showView("dashboard");
        renderDashboard();
        showToast(`Welcome back, ${currentUser.name}`);
      });
    } else {
      await pearlTransition("Setting up your Google profile...", () => {
        startOnboardingForGoogleUser(fbUser);
        showView("register");
        showToast(
          mode === "login"
            ? "Google account connected! Finish setting up your Pearly vault."
            : "Google account linked! Complete your profile details."
        );
      });
    }
  } catch (err) {
    console.error("Google sign-in error:", err);
    showToast(friendlyFirebaseError(err));
  }
}
/* =========================================================
   REGISTRATION WIZARD (6 STAGES)
   ========================================================= */
function resetRegistration() {
  regStep = 1;
  generatedOtp = null;
  pendingGoogleUser = null;

  document.getElementById("reg-name").value = "";
  document.getElementById("reg-email").value = "";
  document.getElementById("reg-email").disabled = false;
  document.getElementById("reg-password").value = "";
  document.getElementById("reg-password-field").classList.remove("hidden");
  document.getElementById("btn-reg-google").classList.remove("hidden");
  document.getElementById("reg-manual-divider").classList.remove("hidden");
  document.getElementById("google-linked-banner").classList.add("hidden");

  document.getElementById("reg-income").value = "";
  document.getElementById("reg-country").value = "";
  document.getElementById("reg-city").value = "";
  document.getElementById("reg-phone").value = "";
  document.getElementById("reg-otp").value = "";
  document.getElementById("otp-section").classList.add("hidden");
  document.getElementById("otp-hint").textContent = "";
  document.getElementById("reg-bank-name").value = "";
  document.getElementById("reg-bank-balance").value = "";

  updateWizardUI();
}

function updateWizardUI() {
  for (let i = 1; i <= 6; i++) {
    const stepEl = document.getElementById(`reg-step-${i}`);
    stepEl.classList.toggle("hidden", i !== regStep);
  }
  document.getElementById("reg-step-text").textContent = `Step ${regStep} of 6`;
  document.getElementById("reg-progress-fill").style.width = `${(regStep / 6) * 100}%`;

  const backBtn = document.getElementById("btn-reg-back");
  const nextBtn = document.getElementById("btn-reg-next");
  backBtn.classList.toggle("hidden", regStep === 1);
  nextBtn.textContent = regStep === 6 ? "Complete Setup" : "Continue";
}

function validateCurrentRegStep() {
  if (regStep === 1) {
    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const pass = document.getElementById("reg-password").value;

    if (!name || !email) {
      showToast("Enter your full name and email address.");
      return false;
    }
    if (!pendingGoogleUser && pass.length < 6) {
      showToast("Create a password with at least 6 characters.");
      return false;
    }
  } else if (regStep === 2) {
    const income = parseFormattedNumber(document.getElementById("reg-income").value);
    if (income <= 0) {
      showToast("Please enter your estimated yearly income.");
      return false;
    }
  } else if (regStep === 3) {
    const country = document.getElementById("reg-country").value.trim();
    const city = document.getElementById("reg-city").value.trim();
    if (!country || !city) {
      showToast("Please enter both your country and city.");
      return false;
    }
  } else if (regStep === 4) {
    const phone = document.getElementById("reg-phone").value.trim();
    const otpInput = document.getElementById("reg-otp").value.trim();
    if (!phone) {
      showToast("Please enter your phone number and send a code.");
      return false;
    }
    if (!generatedOtp) {
      showToast("Click 'Send Code' to verify your phone number.");
      return false;
    }
    if (otpInput !== generatedOtp) {
      showToast(`Code mismatch. Enter ${generatedOtp} to verify.`);
      return false;
    }
  } else if (regStep === 5) {
    const selected = document.querySelectorAll('input[name="services"]:checked');
    if (selected.length === 0) {
      showToast("Select at least one Pearly Tracking service.");
      return false;
    }
  } else if (regStep === 6) {
    const bankName = document.getElementById("reg-bank-name").value.trim();
    if (!bankName) {
      showToast("Enter a name for your initial bank ledger.");
      return false;
    }
  }
  return true;
}

async function completeRegistration() {
  const nextBtn = document.getElementById("btn-reg-next");
  nextBtn.disabled = true;
  nextBtn.textContent = "Creating Vault...";

  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim().toLowerCase();
  const password = document.getElementById("reg-password").value;
  const currency = document.getElementById("reg-currency").value;
  const yearlyIncome = parseFormattedNumber(document.getElementById("reg-income").value);
  const country = document.getElementById("reg-country").value.trim();
  const city = document.getElementById("reg-city").value.trim();
  const phone = document.getElementById("reg-phone").value.trim();
  const services = Array.from(document.querySelectorAll('input[name="services"]:checked')).map(
    (cb) => cb.value
  );

  const bankName = document.getElementById("reg-bank-name").value.trim();
  const bankType = document.getElementById("reg-bank-type").value;
  const initialBalance = parseFormattedNumber(document.getElementById("reg-bank-balance").value);

  try {
    let fbUser = pendingGoogleUser || auth.currentUser;

    if (!fbUser) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      fbUser = cred.user;
      await updateProfile(fbUser, { displayName: name });
    }

    const newUserProfile = {
      uid: fbUser.uid,
      name,
      email: fbUser.email || email,
      authProvider: pendingGoogleUser ? "google" : "email",
      currency,
      yearlyIncome,
      location: `${city}, ${country}`,
      phone,
      services,
      ledgers: [
        {
          id: "ledger_" + Date.now(),
          name: bankName,
          type: bankType,
          balance: initialBalance
        }
      ],
      transactions: [],
      createdAt: new Date().toISOString()
    };

    const saved = await saveUserToCloud(fbUser.uid, newUserProfile);
    if (!saved) {
      nextBtn.disabled = false;
      nextBtn.textContent = "Complete Setup";
      return;
    }

    currentUid = fbUser.uid;
    currentUser = newUserProfile;
    pendingGoogleUser = null;

    await pearlTransition("Building your Pearly Banking vault...", () => {
      showView("dashboard");
      renderDashboard();
      showToast("Vault created and synced to cloud!");
    });
  } catch (err) {
    console.error("Registration error:", err);
    showToast(friendlyFirebaseError(err));
  } finally {
    nextBtn.disabled = false;
    nextBtn.textContent = regStep === 6 ? "Complete Setup" : "Continue";
  }
}

/* =========================================================
   DASHBOARD RENDERING & CLOUD SYNC
   ========================================================= */
async function persistCurrentUser() {
  if (!currentUser || !currentUid) return;
  await saveUserToCloud(currentUid, currentUser);
}

function renderDashboard() {
  if (!currentUser) return;
  const cur = currentUser.currency || "LKR";

  document.getElementById("dash-user-name").textContent = currentUser.name;

  const ledgers = currentUser.ledgers || [];
  const transactions = currentUser.transactions || [];

  const totalBalance = ledgers.reduce((sum, l) => sum + (Number(l.balance) || 0), 0);
  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  document.getElementById("dash-total-balance").textContent = formatMoney(totalBalance, cur);
  document.getElementById("dash-yearly-income").textContent = formatMoney(currentUser.yearlyIncome, cur);
  document.getElementById("dash-total-income").textContent = `+${formatMoney(totalIncome, cur)}`;
  document.getElementById("dash-total-expense").textContent = `-${formatMoney(totalExpense, cur)}`;

  const ledgerSelect = document.getElementById("tx-ledger");
  ledgerSelect.innerHTML = ledgers
    .map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)} (${formatMoney(l.balance, cur)})</option>`)
    .join("");

  renderTransactions();
  renderCategoryBars();
  renderLedgers();
  renderProfile();
}

function renderTransactions() {
  const list = document.getElementById("tx-list");
  const filter = document.getElementById("tx-filter").value;
  const cur = currentUser.currency || "LKR";
  const transactions = currentUser.transactions || [];

  const filtered = transactions.filter((t) =>
    filter === "all" ? true : t.type === filter
  );

  if (filtered.length === 0) {
    list.innerHTML = `<li class="empty-state">No transactions recorded yet. Add your first entry on the left.</li>`;
    return;
  }

  list.innerHTML = filtered
    .map((tx) => {
      const ledger = (currentUser.ledgers || []).find((l) => l.id === tx.ledgerId);
      const ledgerName = ledger ? ledger.name : "Account";
      const sign = tx.type === "income" ? "+" : "-";
      return `
        <li class="tx-item">
          <div class="tx-meta">
            <strong>${escapeHtml(tx.title)}</strong>
            <span>${escapeHtml(tx.category)} &bull; ${escapeHtml(ledgerName)} &bull; ${escapeHtml(tx.date)}</span>
          </div>
          <div class="tx-right">
            <span class="tx-amount ${escapeHtml(tx.type)}">${sign}${formatMoney(tx.amount, cur)}</span>
            <button type="button" class="tx-delete" data-tx-id="${escapeHtml(tx.id)}" title="Delete entry">&times;</button>
          </div>
        </li>
      `;
    })
    .join("");
}

function renderCategoryBars() {
  const container = document.getElementById("category-bars");
  const cur = currentUser.currency || "LKR";
  const expenses = (currentUser.transactions || []).filter((t) => t.type === "expense");

  if (expenses.length === 0) {
    container.innerHTML = `<p class="empty-state">Record an expense to see your category breakdown.</p>`;
    return;
  }

  const totals = {};
  let grandTotal = 0;
  expenses.forEach((tx) => {
    totals[tx.category] = (totals[tx.category] || 0) + Number(tx.amount || 0);
    grandTotal += Number(tx.amount || 0);
  });

  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  container.innerHTML = sorted
    .map(([cat, amount]) => {
      const pct = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;
      return `
        <div class="cat-row">
          <div class="cat-row-head">
            <span>${escapeHtml(cat)}</span>
            <span>${formatMoney(amount, cur)} (${pct}%)</span>
          </div>
          <div class="cat-track">
            <div class="cat-fill" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderLedgers() {
  const grid = document.getElementById("ledgers-grid");
  const cur = currentUser.currency || "LKR";
  const ledgers = currentUser.ledgers || [];

  grid.innerHTML = ledgers
    .map(
      (l) => `
      <div class="ledger-card">
        <div class="ledger-card-top">
          <span>${escapeHtml(l.type)}</span>
          ${ledgers.length > 1 ? `<button type="button" class="ledger-delete" data-ledger-id="${escapeHtml(l.id)}" title="Remove ledger">&times;</button>` : ""}
        </div>
        <h4>${escapeHtml(l.name)}</h4>
        <strong>${formatMoney(l.balance, cur)}</strong>
      </div>
    `
    )
    .join("");
}

function renderProfile() {
  const container = document.getElementById("profile-details");
  const cur = currentUser.currency || "LKR";

  const rows = [
    { label: "Full Name", value: currentUser.name },
    { label: "Email Address", value: currentUser.email },
    { label: "Account Storage", value: "Firebase Cloud Firestore" },
    { label: "Location", value: currentUser.location || "Not set" },
    { label: "Verified Phone", value: currentUser.phone || "Not set" },
    { label: "Yearly Income", value: formatMoney(currentUser.yearlyIncome, cur) },
    { label: "Active Services", value: (currentUser.services || []).join(", ") }
  ];

  container.innerHTML = rows
    .map(
      (r) => `
      <div class="profile-item">
        <span>${escapeHtml(r.label)}</span>
        <strong>${escapeHtml(r.value)}</strong>
      </div>
    `
    )
    .join("");
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  if (window.location.protocol === "file:") {
    document.getElementById("protocol-banner").classList.remove("hidden");
  }

  attachCommaFormatting();

  document.getElementById("entry-pearl-btn").addEventListener("click", runEntryPearlAnimation);

  document.getElementById("btn-go-register").addEventListener("click", () => {
    pearlTransition("Opening registration...", () => {
      resetRegistration();
      showView("register");
    });
  });

  document.getElementById("btn-go-login").addEventListener("click", () => {
    pearlTransition("Opening login portal...", () => showView("login"));
  });

  document.getElementById("link-to-register").addEventListener("click", () => {
    pearlTransition("Switching to registration...", () => {
      resetRegistration();
      showView("register");
    });
  });

  document.getElementById("btn-exit-register").addEventListener("click", async () => {
    if (pendingGoogleUser) {
      await signOut(auth);
      pendingGoogleUser = null;
    }
    pearlTransition("Returning...", () => showView("welcome"));
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-nav");
      pearlTransition("Returning...", () => showView(dest));
    });
  });

  // Real Google Sign-In buttons
  document.getElementById("btn-reg-google").addEventListener("click", () => handleGoogleAuth("register"));
  document.getElementById("btn-login-google").addEventListener("click", () => handleGoogleAuth("login"));

  // Email/Password Login
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("btn-login-submit");
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const password = document.getElementById("login-password").value;

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const profile = await loadUserFromCloud(cred.user.uid);

      if (!profile) {
        showToast("Account exists, finishing setup...");
        startOnboardingForGoogleUser(cred.user);
        showView("register");
        return;
      }

      await pearlTransition("Unlocking your cloud vault...", () => {
        currentUid = cred.user.uid;
        currentUser = profile;
        showView("dashboard");
        renderDashboard();
        showToast(`Welcome back, ${currentUser.name}`);
      });
    } catch (err) {
      console.error("Login error:", err);
      showToast(friendlyFirebaseError(err));
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Login";
    }
  });

  // Phone verification step
  document.getElementById("btn-send-otp").addEventListener("click", () => {
    const phone = document.getElementById("reg-phone").value.trim();
    if (phone.length < 7) {
      showToast("Enter a valid phone number first.");
      return;
    }
    generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    document.getElementById("otp-section").classList.remove("hidden");
    document.getElementById("otp-hint").textContent = `Verification code: ${generatedOtp}`;
    showToast(`Verification code ready for ${phone}`);
  });

  // Wizard Back / Next
  document.getElementById("btn-reg-back").addEventListener("click", () => {
    if (regStep > 1) {
      regStep--;
      updateWizardUI();
    }
  });

  document.getElementById("btn-reg-next").addEventListener("click", () => {
    if (!validateCurrentRegStep()) return;

    if (regStep < 6) {
      pearlTransition("Saving step...", () => {
        regStep++;
        updateWizardUI();
      });
    } else {
      completeRegistration();
    }
  });

  // Dashboard Tabs
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetTab = tab.dataset.tab;
      pearlTransition("Switching view...", () => {
        document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
        document.getElementById(`tab-${targetTab}`).classList.remove("hidden");
      });
    });
  });

  // Add Transaction + Sync to Firestore
  document.getElementById("tx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const type = document.getElementById("tx-type").value;
    const ledgerId = document.getElementById("tx-ledger").value;
    const title = document.getElementById("tx-title").value.trim();
    const category = document.getElementById("tx-category").value;
    const amount = parseFormattedNumber(document.getElementById("tx-amount").value);

    if (!title || amount <= 0) {
      showToast("Enter a description and valid amount.");
      return;
    }

    const ledger = (currentUser.ledgers || []).find((l) => l.id === ledgerId);
    if (!ledger) return;

    ledger.balance = Number(ledger.balance || 0) + (type === "income" ? amount : -amount);
    currentUser.transactions = currentUser.transactions || [];
    currentUser.transactions.unshift({
      id: "tx_" + Date.now(),
      type,
      ledgerId,
      title,
      category,
      amount,
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })
    });

    e.target.reset();
    renderDashboard();
    await persistCurrentUser();
    showToast("Transaction synced to cloud.");
  });

  // Delete Transaction + Sync to Firestore
  document.getElementById("tx-list").addEventListener("click", async (e) => {
    const btn = e.target.closest(".tx-delete");
    if (!btn) return;
    const txId = btn.dataset.txId;
    const idx = (currentUser.transactions || []).findIndex((t) => t.id === txId);
    if (idx === -1) return;

    const tx = currentUser.transactions[idx];
    const ledger = (currentUser.ledgers || []).find((l) => l.id === tx.ledgerId);
    if (ledger) {
      ledger.balance = Number(ledger.balance || 0) + (tx.type === "income" ? -tx.amount : tx.amount);
    }

    currentUser.transactions.splice(idx, 1);
    renderDashboard();
    await persistCurrentUser();
    showToast("Transaction removed & synced.");
  });

  document.getElementById("tx-filter").addEventListener("change", renderTransactions);

  // Add New Ledger + Sync to Firestore
  document.getElementById("ledger-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("new-ledger-name").value.trim();
    const type = document.getElementById("new-ledger-type").value;
    const balance = parseFormattedNumber(document.getElementById("new-ledger-balance").value);

    if (!name) return;

    currentUser.ledgers = currentUser.ledgers || [];
    currentUser.ledgers.push({
      id: "ledger_" + Date.now(),
      name,
      type,
      balance
    });

    e.target.reset();
    renderDashboard();
    await persistCurrentUser();
    showToast(`Ledger "${name}" saved to cloud.`);
  });

  // Remove extra ledger + Sync to Firestore
  document.getElementById("ledgers-grid").addEventListener("click", async (e) => {
    const btn = e.target.closest(".ledger-delete");
    if (!btn) return;
    if ((currentUser.ledgers || []).length <= 1) {
      showToast("You must keep at least one bank ledger.");
      return;
    }
    const ledgerId = btn.dataset.ledgerId;
    currentUser.ledgers = currentUser.ledgers.filter((l) => l.id !== ledgerId);
    renderDashboard();
    await persistCurrentUser();
    showToast("Ledger removed & synced.");
  });

  // Logout
  document.getElementById("btn-logout").addEventListener("click", async () => {
    await pearlTransition("Signing out safely...", async () => {
      await signOut(auth);
      currentUid = null;
      currentUser = null;
      showView("welcome");
      showToast("Signed out.");
    });
  });
});
