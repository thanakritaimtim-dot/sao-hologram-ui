/**
 * SAO Hologram AR Prototype — Interactive UX/UI + Gesture + Optional MediaPipe Hand Tracking
 */
(() => {
  const audio = window.saoAudio;

  // DOM Elements
  const holoStage = document.getElementById("holoStage");
  const holoCursor = document.getElementById("holoCursor");
  const saoMenuWrapper = document.getElementById("saoMenuWrapper");
  const swipeHint = document.getElementById("swipeHint");
  const orbButtons = Array.from(document.querySelectorAll(".sao-orb"));
  const subpanelTitle = document.getElementById("subpanelTitle");
  const subpanelBody = document.getElementById("subpanelBody");
  const subpanelPointer = document.getElementById("subpanelPointer");
  const btnCloseMenu = document.getElementById("btnCloseMenu");
  const btnMute = document.getElementById("btnMute");
  const audioLed = document.getElementById("audioLed");
  const btnHandTrack = document.getElementById("btnHandTrack");
  const handLed = document.getElementById("handLed");
  const btnDwellToggle = document.getElementById("btnDwellToggle");
  const dwellLed = document.getElementById("dwellLed");
  const dwellProgressCircle = document.getElementById("dwellProgressCircle");
  const gestureStatus = document.getElementById("gestureStatus");
  const hudClock = document.getElementById("hudClock");
  const hpBarFill = document.getElementById("hpBarFill");
  const hpValues = document.getElementById("hpValues");
  const hpStatus = document.getElementById("hpStatus");
  const btnDamage = document.getElementById("btnDamage");
  const btnHeal = document.getElementById("btnHeal");
  const modalBackdrop = document.getElementById("saoModalBackdrop");
  const dialogTitle = document.getElementById("dialogTitle");
  const dialogMessage = document.getElementById("dialogMessage");
  const btnDialogYes = document.getElementById("btnDialogYes");
  const btnDialogNo = document.getElementById("btnDialogNo");
  const toastContainer = document.getElementById("toastContainer");
  const webcamVideo = document.getElementById("webcamVideo");
  const handCanvas = document.getElementById("handCanvas");
  const handCtx = handCanvas.getContext("2d");

  // Voice-Activated Link Start Boot Elements
  const linkStartOverlay = document.getElementById("linkStartOverlay");
  const linkStartStandby = document.getElementById("linkStartStandby");
  const btnStartVoice = document.getElementById("btnStartVoice");
  const micBtnLabel = document.getElementById("micBtnLabel");
  const voiceTranscript = document.getElementById("voiceTranscript");
  const btnManualLinkStart = document.getElementById("btnManualLinkStart");
  const btnSkipBoot = document.getElementById("btnSkipBoot");
  const linkStartVideo = document.getElementById("linkStartVideo");
  const btnSkipVideo = document.getElementById("btnSkipVideo");
  const linkStartFlash = document.getElementById("linkStartFlash");
  const btnReplayLinkStart = document.getElementById("btnReplayLinkStart");

  // Application State
  const state = {
    menuOpen: false,
    activePanel: "profile",
    maxHp: 18500,
    hp: 15540,
    equippedWeapon: "Elucidator",
    parallaxEnabled: true,
    pendingDialogAction: null,
    handTrackingActive: false,
    dwellEnabled: true,
    dwellDurationMs: 500,
    lastPinchState: false,
    handSwipeStartY: null,
    lastSwipeTime: 0,
  };

  // =========================================================================
  // CLOCK & TOAST NOTIFICATIONS
  // =========================================================================
  function updateClock() {
    const now = new Date();
    hudClock.textContent = now.toTimeString().split(" ")[0];
  }
  updateClock();
  setInterval(updateClock, 1000);

  function showToast(message) {
    const el = document.createElement("div");
    el.className = "sao-toast";
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(-8px)";
      el.style.transition = "all 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  // =========================================================================
  // HP BAR SIMULATION
  // =========================================================================
  function renderHp() {
    const pct = Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100));
    hpBarFill.style.width = `${pct}%`;
    hpValues.textContent = `${state.hp} / ${state.maxHp}`;

    hpBarFill.classList.remove("yellow", "red");
    if (pct <= 25) {
      hpBarFill.classList.add("red");
      hpStatus.textContent = "DANGER";
      hpStatus.style.color = "#ff4757";
      hpStatus.style.borderColor = "rgba(255,71,87,0.6)";
      hpStatus.style.background = "rgba(255,71,87,0.18)";
    } else if (pct <= 55) {
      hpBarFill.classList.add("yellow");
      hpStatus.textContent = "CAUTION";
      hpStatus.style.color = "#f2d03b";
      hpStatus.style.borderColor = "rgba(242,208,59,0.6)";
      hpStatus.style.background = "rgba(242,208,59,0.18)";
    } else {
      hpStatus.textContent = "GREEN";
      hpStatus.style.color = "#5ce65c";
      hpStatus.style.borderColor = "rgba(92,230,92,0.5)";
      hpStatus.style.background = "rgba(92,230,92,0.2)";
    }
  }

  btnDamage.addEventListener("click", () => {
    state.hp = Math.max(1200, state.hp - Math.round(state.maxHp * 0.25));
    renderHp();
    audio.playAlert();
    showToast("WARNING: HP DECREASED");
  });

  btnHeal.addEventListener("click", () => {
    state.hp = state.maxHp;
    renderHp();
    audio.playEquip();
    showToast("HEALING CRYSTAL APPLIED — HP RESTORED");
  });

  // =========================================================================
  // SAO MENU OPEN / CLOSE & PANEL RENDERING
  // =========================================================================
  function openMenu(withLinkStart = false) {
    if (state.menuOpen) return;
    state.menuOpen = true;
    saoMenuWrapper.classList.add("open");
    saoMenuWrapper.setAttribute("aria-hidden", "false");
    swipeHint.classList.add("hidden");
    if (withLinkStart) {
      audio.playLinkStart();
      showToast("LINK START — HOLOGRAM INTERFACE ONLINE");
    } else {
      audio.playMenuOpen();
    }
    selectPanel(state.activePanel, false);
  }

  function closeMenu() {
    if (!state.menuOpen) return;
    state.menuOpen = false;
    saoMenuWrapper.classList.remove("open");
    saoMenuWrapper.setAttribute("aria-hidden", "true");
    swipeHint.classList.remove("hidden");
    audio.playMenuClose();
  }

  function selectPanel(panelKey, playSound = true) {
    state.activePanel = panelKey;
    const index = orbButtons.findIndex((btn) => btn.dataset.panel === panelKey);
    orbButtons.forEach((btn, i) => btn.classList.toggle("active", i === index));

    // Align triangular pointer to active orb (66px orb + 14px gap = 80px step)
    const pointerTop = 26 + index * 80;
    subpanelPointer.style.top = `${pointerTop}px`;

    if (playSound) audio.playPanelSlide();
    renderPanelContent(panelKey);
  }

  function renderPanelContent(panelKey) {
    if (panelKey === "profile") {
      subpanelTitle.textContent = "PLAYER PROFILE";
      subpanelBody.innerHTML = `
        <div class="profile-card">
          <div class="profile-header-box">
            <div class="avatar-silhouette">
              <img src="assets/ui/SAO_Man.svg" alt="Player" />
            </div>
            <div>
              <div style="font-family: var(--font-display); font-weight:700; font-size:20px; letter-spacing:2px;">KIRITO</div>
              <div style="font-size:14px; color:#4f6072; font-weight:600;">Black Swordsman • AR Glasses Mode</div>
              <div style="font-size:13px; color:#d4820a; font-weight:700; margin-top:2px;">EQUIPPED: ${state.equippedWeapon}</div>
            </div>
          </div>
          <div class="stat-row"><span>STR</span><div class="stat-track"><div class="stat-fill" style="width:92%"></div></div><span>942</span></div>
          <div class="stat-row"><span>AGI</span><div class="stat-track"><div class="stat-fill" style="width:96%"></div></div><span>985</span></div>
          <div class="stat-row"><span>VIT</span><div class="stat-track"><div class="stat-fill" style="width:81%"></div></div><span>810</span></div>
          <div class="stat-row"><span>DEX</span><div class="stat-track"><div class="stat-fill" style="width:88%"></div></div><span>890</span></div>
          <div class="sao-list" style="margin-top:6px;">
            <div class="sao-list-item" data-action="testNotify">
              <span class="sao-list-item-left"><img src="assets/icons/Skills.svg" class="sao-mini-icon" alt="" /> Ping Party Members</span>
              <span class="item-meta">NOTIFY ▸</span>
            </div>
          </div>
        </div>
      `;
    } else if (panelKey === "inventory") {
      subpanelTitle.textContent = "EQUIPMENT & ITEMS";
      const items = [
        { name: "Elucidator", type: "ONE-HANDED SWORD", action: "equip", icon: "assets/icons/Dual_Blades.svg" },
        { name: "Dark Repulser", type: "CRYSTAL SWORD", action: "equip", icon: "assets/icons/Dual_Blades.svg" },
        { name: "Blackwyrm Coat", type: "ARMOR", action: "equip", icon: "assets/icons/Equipment.svg" },
        { name: "Teleport Crystal", type: "CRYSTAL x3", action: "use", icon: "assets/icons/Items.svg" },
        { name: "Healing Potion", type: "CONSUMABLE x12", action: "heal", icon: "assets/icons/Items.svg" },
      ];
      subpanelBody.innerHTML = `
        <div class="sao-list">
          ${items
            .map(
              (item) => `
            <div class="sao-list-item" data-item="${item.name}" data-item-action="${item.action}">
              <span class="sao-list-item-left"><img src="${item.icon}" class="sao-mini-icon" alt="" /> ${item.name}</span>
              <span class="item-meta">${item.type}</span>
            </div>`
            )
            .join("")}
        </div>
      `;
    } else if (panelKey === "map") {
      subpanelTitle.textContent = "AR SPATIAL RADAR";
      subpanelBody.innerHTML = `
        <div class="radar-wrap">
          <div class="radar-circle">
            <div class="radar-ring"></div>
            <div class="radar-ring inner"></div>
            <div class="radar-sweep"></div>
            <div class="radar-blip" style="top: 32%; left: 62%;"></div>
            <div class="radar-blip" style="top: 66%; left: 38%;"></div>
            <div class="radar-blip amber" style="top: 28%; left: 34%;"></div>
          </div>
          <div style="font-size:13px; font-weight:700; letter-spacing:1px; color:#2b3c4e;">
            FLOOR 74 — SPATIAL TRACKING ACTIVE
          </div>
          <div class="sao-list" style="width:100%;">
            <div class="sao-list-item" data-action="scanPing">
              <span>Run Spatial Sonar Ping</span>
              <span class="item-meta">SCAN ▸</span>
            </div>
          </div>
        </div>
      `;
    } else if (panelKey === "sounds") {
      subpanelTitle.textContent = "SAO SOUND PACK LAB";
      const pads = [
        { key: "menuOpen", label: "Menu Summon", desc: "Popup.SAO.Launcher.wav" },
        { key: "menuClose", label: "Menu Dismiss", desc: "Dismiss.SAO.Launcher.wav" },
        { key: "confirm", label: "Select / Click", desc: "Feedback.SAO.Click.wav" },
        { key: "cancel", label: "Cancel / Back", desc: "Dismiss.SAO.Message.wav" },
        { key: "panelSlide", label: "Panel Open", desc: "Popup.SAO.Panel.wav" },
        { key: "dialogOpen", label: "Dialog Popup", desc: "Popup.SAO.Message.wav" },
        { key: "equip", label: "Item / Present", desc: "Notify.SAO.Present.wav" },
        { key: "alert", label: "Danger Alert", desc: "Notify.SAO.Alert.wav" },
        { key: "notify", label: "Message", desc: "Notify.SAO.Message.wav" },
        { key: "welcome", label: "Welcome SAO", desc: "Ready.SAO.Welcome.wav" },
        { key: "linkStart", label: "NerveGear Boot", desc: "Startup.SAO.NerveGear.wav" },
        { key: "linkStartVoice", label: "Link Start! (Kirito)", desc: "LinkStart.SAO.Kirito.wav" },
      ];
      subpanelBody.innerHTML = `
        <div class="sao-list" style="margin-bottom:10px;">
          <div class="sao-list-item" data-action="toggleAudioSource">
            <span>Sound Source</span>
            <span class="item-meta">${audio.useRealAudio ? "REAL SAO .WAV" : "WEB AUDIO SYNTH"}</span>
          </div>
        </div>
        <div class="sfx-grid">
          ${pads
            .map(
              (p) => `
            <button class="sfx-pad" data-play-sfx="${p.key}">
              <strong>${p.label}</strong>
              <span>${p.desc}</span>
            </button>`
            )
            .join("")}
        </div>
        <div class="tuning-box">
          <div class="tuning-row">
            <span>PITCH / SPEED</span>
            <input type="range" id="sliderPitch" min="0.7" max="1.4" step="0.05" value="${audio.pitchMultiplier}" />
          </div>
        </div>
      `;
    } else if (panelKey === "system") {
      subpanelTitle.textContent = "AR GLASSES SYSTEM";
      subpanelBody.innerHTML = `
        <div class="sao-list">
          <div class="sao-list-item" data-action="toggleParallax">
            <span>3D Hologram Depth Tilt</span>
            <span class="item-meta">${state.parallaxEnabled ? "ENABLED" : "OFF"}</span>
          </div>
          <div class="sao-list-item" data-action="toggleCamera">
            <span>MediaPipe Hand Tracking</span>
            <span class="item-meta">${state.handTrackingActive ? "ACTIVE" : "OFF"}</span>
          </div>
          <div class="sao-list-item" data-action="logoutConfirm">
            <span class="sao-list-item-left"><img src="assets/icons/Logout.svg" class="sao-mini-icon" alt="" /> System Logout</span>
            <span class="item-meta">EXIT ▸</span>
          </div>
        </div>
      `;
    }

    bindDynamicPanelEvents();
  }

  function bindDynamicPanelEvents() {
    // Hover sound on interactive list items & pads
    subpanelBody.querySelectorAll(".sao-list-item, .sfx-pad").forEach((el) => {
      el.addEventListener("mouseenter", () => audio.playHover());
    });

    // SFX Lab Pads
    subpanelBody.querySelectorAll("[data-play-sfx]").forEach((btn) => {
      btn.addEventListener("click", () => audio.play(btn.dataset.playSfx));
    });

    const sliderPitch = document.getElementById("sliderPitch");
    const sliderReverb = document.getElementById("sliderReverb");
    if (sliderPitch) {
      sliderPitch.addEventListener("input", (e) => {
        audio.setPitch(parseFloat(e.target.value));
        audio.playHover();
      });
    }
    if (sliderReverb) {
      sliderReverb.addEventListener("input", (e) => {
        audio.setReverb(parseFloat(e.target.value));
      });
    }

    // Inventory Item Clicks -> Classic SAO O/X Confirmation Dialog
    subpanelBody.querySelectorAll("[data-item]").forEach((el) => {
      el.addEventListener("click", () => {
        const name = el.dataset.item;
        const action = el.dataset.itemAction;
        audio.playConfirm();
        openDialog(
          "MATERIALIZE ITEM",
          `Do you want to ${action === "equip" ? "equip" : "use"} "${name}"?`,
          () => {
            if (action === "equip") {
              state.equippedWeapon = name;
              audio.playEquip();
              showToast(`EQUIPPED: ${name.toUpperCase()}`);
            } else if (action === "heal") {
              state.hp = state.maxHp;
              renderHp();
              audio.playEquip();
              showToast("HP FULLY RESTORED");
            } else {
              audio.playLinkStart();
              showToast(`ACTIVATED: ${name.toUpperCase()}`);
            }
          }
        );
      });
    });

    // System & Profile Actions
    subpanelBody.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", () => {
        const act = el.dataset.action;
        if (act === "testNotify") {
          audio.playNotify();
          showToast("PARTY INVITE SENT TO ASUNA");
        } else if (act === "scanPing") {
          audio.playNotify();
          showToast("RADAR SCAN: 3 ENTITIES DETECTED");
        } else if (act === "toggleParallax") {
          state.parallaxEnabled = !state.parallaxEnabled;
          if (!state.parallaxEnabled) holoStage.style.transform = "";
          audio.playConfirm();
          renderPanelContent("system");
        } else if (act === "toggleCamera") {
          audio.playConfirm();
          toggleHandTracking();
        } else if (act === "toggleAudioSource") {
          audio.useRealAudio = !audio.useRealAudio;
          audio.playConfirm();
          renderPanelContent("sounds");
          showToast(audio.useRealAudio ? "AUDIO: REAL SAO .WAV" : "AUDIO: WEB AUDIO SYNTH");
        } else if (act === "logoutConfirm") {
          audio.playAlert();
          openDialog("SYSTEM WARNING", "Disconnect AR Hologram Session?", () => {
            closeMenu();
            showToast("SESSION DISCONNECTED");
          });
        }
      });
    });
  }

  // =========================================================================
  // SAO CONFIRMATION DIALOG (O / X)
  // =========================================================================
  function openDialog(title, message, onConfirm) {
    dialogTitle.textContent = title;
    dialogMessage.textContent = message;
    state.pendingDialogAction = onConfirm;
    modalBackdrop.classList.remove("hidden");
  }

  function closeDialog() {
    modalBackdrop.classList.add("hidden");
    state.pendingDialogAction = null;
  }

  btnDialogYes.addEventListener("mouseenter", () => audio.playHover());
  btnDialogNo.addEventListener("mouseenter", () => audio.playHover());

  btnDialogYes.addEventListener("click", () => {
    const fn = state.pendingDialogAction;
    closeDialog();
    audio.playConfirm();
    if (fn) fn();
  });

  btnDialogNo.addEventListener("click", () => {
    closeDialog();
    audio.playCancel();
  });

  // =========================================================================
  // CORE UI EVENT LISTENERS
  // =========================================================================
  orbButtons.forEach((btn) => {
    btn.addEventListener("mouseenter", () => audio.playHover());
    btn.addEventListener("click", () => selectPanel(btn.dataset.panel, true));
  });

  btnCloseMenu.addEventListener("click", closeMenu);

  btnMute.addEventListener("click", () => {
    audio.setMuted(!audio.muted);
    btnMute.textContent = audio.muted ? "OFF" : "ON";
    btnMute.classList.toggle("active", !audio.muted);
    audioLed.classList.toggle("active", !audio.muted);
    if (!audio.muted) audio.playConfirm();
  });

  document.querySelectorAll(".sfx-chip").forEach((chip) => {
    chip.addEventListener("click", () => audio.play(chip.dataset.sfx));
  });

  // Keyboard shortcut: Space or M toggles menu, Escape closes modal/menu
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key.toLowerCase() === "m") {
      e.preventDefault();
      state.menuOpen ? closeMenu() : openMenu(false);
    } else if (e.key === "Escape") {
      if (!modalBackdrop.classList.contains("hidden")) {
        closeDialog();
        audio.playCancel();
      } else {
        closeMenu();
      }
    }
  });

  // =========================================================================
  // 2-SECOND DWELL-TO-CLICK ENGINE (Works for MediaPipe Finger & Mouse)
  // =========================================================================
  const DWELL_CIRCUMFERENCE = 2 * Math.PI * 20; // r = 20 -> ~125.66
  const CLICKABLE_SELECTOR =
    "button, .sao-list-item, .sfx-pad, .sfx-chip, .mini-pill, .tel-btn, .link-start-btn, .sao-orb, .sao-choice-btn, .subpanel-close";

  const dwell = {
    target: null,
    startTime: 0,
    firedForTarget: false,
    cursorX: -999,
    cursorY: -999,
  };

  function resetDwell() {
    dwell.target = null;
    dwell.startTime = 0;
    dwell.firedForTarget = false;
    holoCursor.classList.remove("dwelling");
    if (dwellProgressCircle) {
      dwellProgressCircle.style.strokeDashoffset = DWELL_CIRCUMFERENCE;
    }
  }

  function updateDwellTarget(clientX, clientY) {
    dwell.cursorX = clientX;
    dwell.cursorY = clientY;

    if (!state.dwellEnabled) {
      if (dwell.target) resetDwell();
      return;
    }

    const rawEl = document.elementFromPoint(clientX, clientY);
    const clickable = rawEl ? rawEl.closest(CLICKABLE_SELECTOR) : null;

    if (!clickable) {
      if (dwell.target) resetDwell();
      return;
    }

    if (clickable !== dwell.target) {
      // Entered a new clickable element
      dwell.target = clickable;
      dwell.startTime = performance.now();
      dwell.firedForTarget = false;
      holoCursor.classList.add("dwelling");
      if (dwellProgressCircle) {
        dwellProgressCircle.style.strokeDashoffset = DWELL_CIRCUMFERENCE;
      }
      // In hand-tracking mode, also give subtle hover feedback on new button
      if (state.handTrackingActive) {
        audio.playHover();
      }
    }
  }

  function dwellTick(now) {
    if (state.dwellEnabled && dwell.target && !dwell.firedForTarget) {
      // Ensure element is still visible/in DOM
      if (!document.body.contains(dwell.target)) {
        resetDwell();
      } else {
        const elapsed = now - dwell.startTime;
        const progress = Math.min(1, elapsed / state.dwellDurationMs);
        if (dwellProgressCircle) {
          dwellProgressCircle.style.strokeDashoffset = DWELL_CIRCUMFERENCE * (1 - progress);
        }

        if (progress >= 1) {
          dwell.firedForTarget = true;
          holoCursor.classList.remove("dwelling");
          holoCursor.classList.add("dwell-fired");
          setTimeout(() => holoCursor.classList.remove("dwell-fired"), 220);

          const elToClick = dwell.target;
          elToClick.click();
        }
      }
    }
    requestAnimationFrame(dwellTick);
  }
  requestAnimationFrame(dwellTick);

  btnDwellToggle.addEventListener("click", () => {
    state.dwellEnabled = !state.dwellEnabled;
    btnDwellToggle.textContent = state.dwellEnabled ? "ON" : "OFF";
    btnDwellToggle.classList.toggle("active", state.dwellEnabled);
    dwellLed.classList.toggle("active", state.dwellEnabled);
    if (!state.dwellEnabled) resetDwell();
    audio.playConfirm();
    showToast(state.dwellEnabled ? "DWELL CLICK (0.5s): ENABLED" : "DWELL CLICK (0.5s): OFF");
  });

  // =========================================================================
  // ANIME SWIPE-DOWN HOLOGRAPHIC LIGHT TRAIL + MOUSE/TOUCH GESTURE
  // =========================================================================
  function resizeCanvas() {
    handCanvas.width = window.innerWidth;
    handCanvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  let pointerDownX = null;
  let pointerDownY = null;
  let swipeTrail = [];
  let summonBurst = null;

  function pushTrailPoint(x, y) {
    swipeTrail.push({ x, y, t: performance.now() });
    if (swipeTrail.length > 26) swipeTrail.shift();
  }

  function triggerSummonBurst(x, y) {
    summonBurst = { x, y, start: performance.now(), duration: 420 };
    swipeTrail = [];
  }

  /** Renders glowing SAO swipe-down light ribbon & summon ring burst */
  function renderSwipeEffects(now) {
    // Only clear canvas here if MediaPipe isn't actively redrawing every frame
    if (!state.handTrackingActive) {
      handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
    }

    // Prune old trail points (> 320ms)
    swipeTrail = swipeTrail.filter((p) => now - p.t < 320);

    if (swipeTrail.length > 1) {
      handCtx.save();
      handCtx.lineCap = "round";
      handCtx.lineJoin = "round";
      for (let i = 1; i < swipeTrail.length; i++) {
        const prev = swipeTrail[i - 1];
        const curr = swipeTrail[i];
        const alpha = Math.max(0, 1 - (now - curr.t) / 320);
        handCtx.strokeStyle = `rgba(0, 217, 255, ${alpha * 0.85})`;
        handCtx.lineWidth = 3 + alpha * 7;
        handCtx.shadowColor = "rgba(0, 217, 255, 0.9)";
        handCtx.shadowBlur = 16;
        handCtx.beginPath();
        handCtx.moveTo(prev.x, prev.y);
        handCtx.lineTo(curr.x, curr.y);
        handCtx.stroke();
      }
      handCtx.restore();
    }

    // Summon ring flash when menu opens
    if (summonBurst) {
      const p = (now - summonBurst.start) / summonBurst.duration;
      if (p >= 1) {
        summonBurst = null;
      } else {
        handCtx.save();
        const radius = 16 + p * 95;
        handCtx.strokeStyle = `rgba(245, 166, 35, ${(1 - p) * 0.95})`;
        handCtx.lineWidth = 4 * (1 - p) + 1;
        handCtx.shadowColor = "rgba(245, 166, 35, 0.9)";
        handCtx.shadowBlur = 20;
        handCtx.beginPath();
        handCtx.arc(summonBurst.x, summonBurst.y, radius, 0, Math.PI * 2);
        handCtx.stroke();
        handCtx.restore();
      }
    }

    requestAnimationFrame(renderSwipeEffects);
  }
  requestAnimationFrame(renderSwipeEffects);

  function updateCursorAndParallax(clientX, clientY) {
    holoCursor.style.left = `${clientX}px`;
    holoCursor.style.top = `${clientY}px`;

    updateDwellTarget(clientX, clientY);

    if (state.parallaxEnabled) {
      const nx = (clientX / window.innerWidth - 0.5) * 2; // -1 to 1
      const ny = (clientY / window.innerHeight - 0.5) * 2;
      const rotY = nx * 9;
      const rotX = -ny * 7;
      holoStage.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    }
  }

  window.addEventListener("pointermove", (e) => {
    if (!state.handTrackingActive) {
      if (e.pointerType === "touch") {
        // On touch devices, skip hover-dwell and just handle swipe-down trail
        if (pointerDownY !== null && !state.menuOpen) {
          pushTrailPoint(e.clientX, e.clientY);
          const dy = e.clientY - pointerDownY;
          const dx = Math.abs(e.clientX - pointerDownX);
          if (dy > 95 && dx < 140) {
            pointerDownY = null;
            pointerDownX = null;
            triggerSummonBurst(e.clientX, e.clientY);
            openMenu(false);
          }
        }
        return;
      }

      updateCursorAndParallax(e.clientX, e.clientY);

      // Draw glowing anime swipe trail while dragging down
      if (pointerDownY !== null && !state.menuOpen) {
        pushTrailPoint(e.clientX, e.clientY);
        const dy = e.clientY - pointerDownY;
        const dx = Math.abs(e.clientX - pointerDownX);
        if (dy > 115 && dx < 140) {
          pointerDownY = null;
          pointerDownX = null;
          triggerSummonBurst(e.clientX, e.clientY);
          openMenu(false);
        }
      }
    }
  });

  window.addEventListener("pointerdown", (e) => {
    holoCursor.classList.add("pinching");
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    // Manual click cancels active dwell so it won't double-fire
    if (dwell.target) {
      dwell.firedForTarget = true;
      holoCursor.classList.remove("dwelling");
    }
  });

  window.addEventListener("pointerup", (e) => {
    holoCursor.classList.remove("pinching");
    if (pointerDownY !== null) {
      const dy = e.clientY - pointerDownY;
      // Classic SAO swipe-down gesture (> 100px downward drag)
      if (dy > 100 && !state.menuOpen) {
        triggerSummonBurst(e.clientX, e.clientY);
        openMenu(false);
      } else if (dy < -130 && state.menuOpen && e.target === document.body) {
        closeMenu();
      }
    }
    pointerDownX = null;
    pointerDownY = null;
  });

  // =========================================================================
  // OPTIONAL MEDIAPIPE HAND TRACKING (Loaded on demand via CDN)
  // =========================================================================
  let handsInstance = null;
  let cameraStream = null;
  let animFrameId = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function toggleHandTracking() {
    if (state.handTrackingActive) {
      stopHandTracking();
      return;
    }

    btnHandTrack.textContent = "LOADING...";
    showToast("INITIALIZING MEDIAPIPE HANDS...");

    try {
      await loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js");

      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      webcamVideo.srcObject = cameraStream;
      webcamVideo.classList.remove("hidden");
      await webcamVideo.play();

      handCanvas.width = window.innerWidth;
      handCanvas.height = window.innerHeight;

      handsInstance = new window.Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
      });

      handsInstance.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.65,
      });

      handsInstance.onResults(onHandResults);

      state.handTrackingActive = true;
      holoCursor.classList.add("hand-active");
      btnHandTrack.textContent = "STOP CAM";
      btnHandTrack.classList.add("active");
      handLed.classList.add("active");
      gestureStatus.textContent = "MEDIAPIPE ACTIVE — HOLD FINGER 0.5s OR PINCH TO CLICK • SWIPE DOWN FOR MENU";
      audio.playLinkStart();
      showToast("HAND TRACKING ONLINE");

      const processFrame = async () => {
        if (!state.handTrackingActive) return;
        if (webcamVideo.readyState >= 2) {
          await handsInstance.send({ image: webcamVideo });
        }
        animFrameId = requestAnimationFrame(processFrame);
      };
      processFrame();
    } catch (err) {
      console.error("MediaPipe Hand Tracking Error:", err);
      btnHandTrack.textContent = "START CAM";
      audio.playAlert();
      showToast("CAMERA / MEDIAPIPE UNAVAILABLE — USING MOUSE MODE");
    }
  }

  function stopHandTracking() {
    state.handTrackingActive = false;
    holoCursor.classList.remove("hand-active");
    if (animFrameId) cancelAnimationFrame(animFrameId);
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    webcamVideo.classList.add("hidden");
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
    btnHandTrack.textContent = "START CAM";
    btnHandTrack.classList.remove("active");
    handLed.classList.remove("active");
    gestureStatus.textContent = "INPUT: MOUSE / TOUCH (3D PARALLAX ACTIVE)";
    audio.playCancel();
  }

  function onHandResults(results) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
      state.handSwipeStartY = null;
      resetDwell();
      return;
    }

    const lm = results.multiHandLandmarks[0];
    // Draw subtle holographic cyan hand skeleton
    handCtx.fillStyle = "rgba(0, 217, 255, 0.85)";
    for (const pt of lm) {
      const x = (1 - pt.x) * handCanvas.width;
      const y = pt.y * handCanvas.height;
      handCtx.beginPath();
      handCtx.arc(x, y, 4, 0, Math.PI * 2);
      handCtx.fill();
    }

    // Index finger tip (#8) & Thumb tip (#4)
    const indexTip = lm[8];
    const thumbTip = lm[4];
    const cursorX = (1 - indexTip.x) * window.innerWidth;
    const cursorY = indexTip.y * window.innerHeight;

    updateCursorAndParallax(cursorX, cursorY);

    // Detect Pinch (distance between thumb tip and index tip)
    const dist = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y);
    const isPinching = dist < 0.055;
    holoCursor.classList.toggle("pinching", isPinching);

    if (isPinching && !state.lastPinchState) {
      // Trigger instant click on element underneath holographic cursor
      const target = document.elementFromPoint(cursorX, cursorY);
      if (target) {
        dwell.firedForTarget = true;
        holoCursor.classList.remove("dwelling");
        target.click();
      }
    }
    state.lastPinchState = isPinching;

    // Detect SAO Anime Index-Finger Swipe-Down Gesture
    // Verify index finger is extended (tip #8 higher/farther from wrist #0 than PIP #6)
    const wrist = lm[0];
    const indexPip = lm[6];
    const tipDist = Math.hypot(indexTip.x - wrist.x, indexTip.y - wrist.y);
    const pipDist = Math.hypot(indexPip.x - wrist.x, indexPip.y - wrist.y);
    const isIndexExtended = tipDist > pipDist * 1.08;

    const now = performance.now();
    if (!state.menuOpen && isIndexExtended) {
      if (state.handSwipeStartY === null) {
        state.handSwipeStartY = indexTip.y;
        state.handSwipeStartX = indexTip.x;
        state.handSwipeStartTime = now;
      } else {
        const dy = indexTip.y - state.handSwipeStartY;
        const dx = Math.abs(indexTip.x - (state.handSwipeStartX || indexTip.x));
        const elapsed = now - (state.handSwipeStartTime || now);

        // Draw glowing SAO light ribbon as index finger pulls downward
        if (dy > 0.03) {
          pushTrailPoint(cursorX, cursorY);
        }

        // Trigger menu summon on crisp downward swipe (> 20% screen height within 950ms)
        if (dy > 0.20 && dx < 0.22 && elapsed < 950 && now - state.lastSwipeTime > 1100) {
          state.lastSwipeTime = now;
          state.handSwipeStartY = null;
          triggerSummonBurst(cursorX, cursorY);
          openMenu(false);
        } else if (indexTip.y < state.handSwipeStartY || elapsed > 1000) {
          // Reset anchor if finger moves up or pauses too long
          state.handSwipeStartY = indexTip.y;
          state.handSwipeStartX = indexTip.x;
          state.handSwipeStartTime = now;
        }
      }
    } else {
      state.handSwipeStartY = null;
    }
  }

  btnHandTrack.addEventListener("click", toggleHandTracking);

  // =========================================================================
  // VOICE-ACTIVATED "LINK START!" BOOT SEQUENCE + FULLSCREEN VIDEO
  // =========================================================================
  let speechRec = null;
  let isListening = false;

  function stopVoiceRecognition() {
    isListening = false;
    btnStartVoice.classList.remove("listening");
    micBtnLabel.textContent = "ACTIVATE VOICE LINK";
    if (speechRec) {
      try {
        speechRec.onend = null;
        speechRec.stop();
      } catch {}
      speechRec = null;
    }
  }

  function finishBootToHud() {
    stopVoiceRecognition();
    try {
      linkStartVideo.pause();
      linkStartVideo.currentTime = 0;
    } catch {}
    linkStartVideo.classList.add("hidden");
    btnSkipVideo.classList.add("hidden");

    // Iconic SAO white flash into AR Glasses HUD
    linkStartFlash.classList.add("active");
    audio.play("welcome");
    setTimeout(() => {
      linkStartOverlay.classList.add("hidden");
      linkStartFlash.classList.remove("active");
      showToast("WELCOME TO SWORD ART ONLINE — SWIPE DOWN TO OPEN MENU");
    }, 360);
  }

  function triggerLinkStartVideo() {
    stopVoiceRecognition();
    voiceTranscript.textContent = "LINK START CONFIRMED!";
    voiceTranscript.classList.add("confirmed");
    audio.playConfirm();

    setTimeout(() => {
      linkStartStandby.classList.add("hidden");
      linkStartVideo.classList.remove("hidden");
      btnSkipVideo.classList.remove("hidden");
      linkStartVideo.currentTime = 0;
      linkStartVideo.muted = false;
      linkStartVideo.play().catch(() => {
        // Fallback if browser blocks unmuted video playback
        linkStartVideo.muted = true;
        linkStartVideo.play().catch(() => finishBootToHud());
      });
    }, 350);
  }

  function startVoiceListening() {
    audio.init();
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      voiceTranscript.textContent = "BROWSER DOES NOT SUPPORT VOICE — CLICK PLAY VIDEO BELOW";
      audio.playAlert();
      return;
    }

    if (isListening) {
      stopVoiceRecognition();
      voiceTranscript.textContent = "STATUS: STANDBY";
      return;
    }

    speechRec = new SpeechRecognition();
    speechRec.lang = "en-US";
    speechRec.continuous = true;
    speechRec.interimResults = true;

    speechRec.onstart = () => {
      isListening = true;
      btnStartVoice.classList.add("listening");
      micBtnLabel.textContent = 'LISTENING... SAY "LINK START!"';
      voiceTranscript.classList.remove("confirmed");
      voiceTranscript.textContent = '🎙 LISTENING — SAY "LINK START!"';
      audio.playNotify();
    };

    speechRec.onresult = (event) => {
      let combined = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + " ";
      }
      const text = combined.trim();
      if (text) {
        voiceTranscript.textContent = `HEARD: "${text.toUpperCase()}"`;
      }

      const lower = text.toLowerCase();
      // Match "link start", "linkstar", "ring start", or Thai phonetics
      if (
        lower.includes("link start") ||
        lower.includes("linkstar") ||
        lower.includes("ring start") ||
        (lower.includes("link") && lower.includes("start")) ||
        lower.includes("ลิงก์สตาร์ท") ||
        lower.includes("ลิ้งสตาร์ท")
      ) {
        triggerLinkStartVideo();
      }
    };

    speechRec.onerror = (e) => {
      if (e.error === "not-allowed") {
        voiceTranscript.textContent = "MIC BLOCKED — ALLOW MICROPHONE OR CLICK PLAY VIDEO";
        stopVoiceRecognition();
      }
    };

    speechRec.onend = () => {
      // Auto-restart listening if still on standby screen
      if (isListening && !linkStartOverlay.classList.contains("hidden")) {
        try {
          speechRec.start();
        } catch {}
      }
    };

    try {
      speechRec.start();
    } catch {
      voiceTranscript.textContent = "COULD NOT START MIC — CLICK PLAY VIDEO BELOW";
    }
  }

  function openBootOverlay() {
    closeMenu();
    linkStartOverlay.classList.remove("hidden");
    linkStartStandby.classList.remove("hidden");
    linkStartVideo.classList.add("hidden");
    btnSkipVideo.classList.add("hidden");
    voiceTranscript.classList.remove("confirmed");
    voiceTranscript.textContent = "STATUS: STANDBY";
  }

  btnStartVoice.addEventListener("click", startVoiceListening);
  btnManualLinkStart.addEventListener("click", triggerLinkStartVideo);
  btnSkipBoot.addEventListener("click", finishBootToHud);
  btnSkipVideo.addEventListener("click", finishBootToHud);
  linkStartVideo.addEventListener("ended", finishBootToHud);
  btnReplayLinkStart.addEventListener("click", () => {
    audio.playConfirm();
    openBootOverlay();
  });

  // Initialize HP HUD
  renderHp();
})();
