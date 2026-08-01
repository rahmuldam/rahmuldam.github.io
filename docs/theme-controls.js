(function () {
  const root = document.documentElement;

  const palettes = [
    { name: "biru", color: "#4582ec" },
    { name: "teal", color: "#148a8a" },
    { name: "ungu", color: "#7652b5" },
    { name: "jingga", color: "#c66722" }
  ];

  const themeKey = "rahmuldam-theme";
  const accentKey = "rahmuldam-accent-index";

  function preferredTheme() {
    const savedTheme = localStorage.getItem(themeKey);

    if (savedTheme === "light" || savedTheme === "dark") {
      return savedTheme;
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function savedAccentIndex() {
    const savedIndex = Number(localStorage.getItem(accentKey));

    if (
      Number.isInteger(savedIndex) &&
      savedIndex >= 0 &&
      savedIndex < palettes.length
    ) {
      return savedIndex;
    }

    return 0;
  }

  function applyTheme(theme) {
    root.setAttribute("data-rahmuldam-theme", theme);
    localStorage.setItem(themeKey, theme);

    const toggle = document.getElementById("rahmuldam-theme-toggle");

    if (toggle) {
      const darkMode = theme === "dark";

      toggle.textContent = darkMode ? "☀" : "☾";
      toggle.setAttribute(
        "aria-label",
        darkMode ? "Gunakan mode terang" : "Gunakan mode gelap"
      );
      toggle.setAttribute(
        "title",
        darkMode ? "Gunakan mode terang" : "Gunakan mode gelap"
      );
    }
  }

  function applyAccent(index) {
    const palette = palettes[index];

    root.style.setProperty("--accent-color", palette.color);
    localStorage.setItem(accentKey, String(index));

    const picker = document.getElementById("rahmuldam-accent-picker");

    if (picker) {
      picker.style.backgroundColor = palette.color;
      picker.setAttribute(
        "aria-label",
        "Warna aksen aktif: " + palette.name + ". Klik untuk mengganti."
      );
      picker.setAttribute(
        "title",
        "Warna aksen: " + palette.name
      );
    }
  }

  function createControls() {
    if (document.getElementById("rahmuldam-theme-controls")) {
      return;
    }

    const controls = document.createElement("div");
    controls.id = "rahmuldam-theme-controls";
    controls.className = "rahmuldam-theme-controls";

    const accentPicker = document.createElement("button");
    accentPicker.id = "rahmuldam-accent-picker";
    accentPicker.className = "rahmuldam-accent-picker";
    accentPicker.type = "button";

    const themeToggle = document.createElement("button");
    themeToggle.id = "rahmuldam-theme-toggle";
    themeToggle.className = "rahmuldam-theme-toggle";
    themeToggle.type = "button";

    controls.appendChild(accentPicker);
    controls.appendChild(themeToggle);

    const navbarTools =
      document.querySelector(".quarto-navbar-tools") ||
      document.querySelector(".navbar-nav.navbar-nav-scroll");

    if (navbarTools) {
      navbarTools.prepend(controls);
    } else {
      document.body.appendChild(controls);
      controls.classList.add("rahmuldam-theme-controls-fixed");
    }

    let accentIndex = savedAccentIndex();

    accentPicker.addEventListener("click", function () {
      accentIndex = (accentIndex + 1) % palettes.length;
      applyAccent(accentIndex);
    });

    themeToggle.addEventListener("click", function () {
      const currentTheme =
        root.getAttribute("data-rahmuldam-theme") || "light";

      applyTheme(currentTheme === "dark" ? "light" : "dark");
    });

    applyAccent(accentIndex);
    applyTheme(preferredTheme());
  }

  applyTheme(preferredTheme());
  applyAccent(savedAccentIndex());

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createControls);
  } else {
    createControls();
  }
})();