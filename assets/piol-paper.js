(() => {
  const dialog = document.getElementById("pm-lightbox");
  const links = Array.from(document.querySelectorAll(".pm-zoom"));
  if (!dialog || typeof dialog.showModal !== "function" || !links.length) return;
  const image = document.getElementById("pm-lightbox-image");
  const title = document.getElementById("pm-lightbox-title");
  const stage = document.getElementById("pm-stage");
  const magnify = document.getElementById("pm-magnify");
  let current = 0;
  let opener = null;

  function setZoom(on) {
    dialog.classList.toggle("pm-enlarged", on);
    magnify.textContent = on ? "Fit page" : "Zoom in";
    magnify.setAttribute("aria-pressed", String(on));
    stage.scrollTop = 0;
    stage.scrollLeft = 0;
  }

  function display(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    const source = link.querySelector("img");
    image.src = link.href;
    image.alt = source.alt;
    title.textContent = link.closest("figure").querySelector("figcaption strong").textContent;
    setZoom(false);
  }

  links.forEach((link, index) => {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      display(index);
      dialog.showModal();
      document.body.classList.add("pm-lock");
    });
  });

  document.getElementById("pm-prev").addEventListener("click", () => display(current - 1));
  document.getElementById("pm-next").addEventListener("click", () => display(current + 1));
  document.getElementById("pm-close").addEventListener("click", () => dialog.close());
  magnify.addEventListener("click", () => setZoom(!dialog.classList.contains("pm-enlarged")));
  image.addEventListener("click", () => setZoom(!dialog.classList.contains("pm-enlarged")));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (dialog.classList.contains("pm-enlarged")) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); display(current - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); display(current + 1); }
  });
  dialog.addEventListener("close", () => {
    document.body.classList.remove("pm-lock");
    if (opener) opener.focus();
  });

  const mobile = window.matchMedia("(max-width: 760px)");
  const live = document.getElementById("live-preview");
  const frame = document.getElementById("pm-pdf");
  const frameSrc = frame.getAttribute("src");

  function updateReader() {
    if (mobile.matches) {
      live.hidden = true;
      frame.removeAttribute("src");
    } else {
      live.hidden = false;
      if (frame.getAttribute("src") !== frameSrc) frame.setAttribute("src", frameSrc);
    }
  }
  updateReader();
  if (mobile.addEventListener) mobile.addEventListener("change", updateReader);
})();
