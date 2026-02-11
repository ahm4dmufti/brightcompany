async function loadComponent(id, path) {
  try {
    const response = await fetch(path);
    const html = await response.text();
    document.getElementById(id).innerHTML = html;
  } catch (error) {
    console.error(`Error loading component from ${path}:`, error);
  }
}

async function initLayout() {
  await Promise.all([
    loadComponent("header-container", "components/header.html"),
    loadComponent("footer-container", "components/footer.html"),
  ]);

  // After components are loaded, we can trigger the initial render if needed
  // or let the main script handle it if it waits for onload.
  if (typeof render === "function") {
    render();
  }
}

// Initial layout load
// We don't call it here to avoid race conditions with script.js window.onload
// Actually, script.js window.onload might run before this.
// So we'll call initLayout and then script.js can do its thing.
