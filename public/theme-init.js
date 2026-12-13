(function () {
  var root = document.documentElement;
  try {
    var stored = localStorage.getItem("arw.theme");
    root.setAttribute(
      "data-arw-theme",
      stored === "light" || stored === "dark" ? stored : "system",
    );
  } catch {
    root.setAttribute("data-arw-theme", "system");
  }
})();
