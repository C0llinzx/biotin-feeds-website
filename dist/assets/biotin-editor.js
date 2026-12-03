const draftForm = document.getElementById("editor-form");
const previewLink = document.getElementById("preview-link");
const statusMessage = document.getElementById("editor-status");
let dirty = false;

draftForm.addEventListener("input", () => {
  dirty = true;
  statusMessage.textContent = "Unsaved changes";
  previewLink?.setAttribute("aria-disabled", "true");
});

previewLink?.addEventListener("click", event => {
  if (dirty) {
    event.preventDefault();
    statusMessage.textContent = "Save the draft before previewing.";
  }
});

draftForm.addEventListener("submit", () => { dirty = false; });
addEventListener("beforeunload", event => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
