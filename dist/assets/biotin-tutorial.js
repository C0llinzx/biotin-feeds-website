(() => {
  const tutorial = document.querySelector(".editor-tutorial");
  const trigger = document.querySelector(".editor-tutorial-trigger");
  if (!tutorial || !trigger || typeof tutorial.showModal !== "function") return;

  const steps = Array.from(tutorial.querySelectorAll("[data-tutorial-step]"));
  const count = tutorial.querySelector("[data-tutorial-count]");
  const progress = tutorial.querySelector("progress");
  const back = tutorial.querySelector("[data-tutorial-back]");
  const next = tutorial.querySelector("[data-tutorial-next]");
  const skip = tutorial.querySelector("[data-tutorial-skip]");
  const storageKey = "biotin-editor-tutorial-seen";
  const targets = {
    navigation: ".editor-collections",
    content: ".editor-tabs",
    draft: '.editor-actions button[form="editor-form"], #preview-link, #editor-status',
    publish: "#preview-link",
  };
  let index = 0;
  let replay = false;
  let highlights = [];

  function clearHighlights() {
    for (const highlight of highlights) highlight.removeAttribute("data-tutorial-highlight");
    highlights = [];
  }

  function showStep() {
    const step = steps[index];
    for (const item of steps) item.hidden = item !== step;
    const heading = step.querySelector("h2");
    tutorial.setAttribute("aria-labelledby", heading.id);
    tutorial.setAttribute("aria-describedby", step.querySelector("p").id);
    count.textContent = "Step " + (index + 1) + " of " + steps.length;
    progress.value = index + 1;
    back.hidden = index === 0;
    next.textContent = index === steps.length - 1 ? "Finish" : "Next";

    clearHighlights();
    highlights = Array.from(document.querySelectorAll(targets[step.dataset.tutorialStep]));
    for (const highlight of highlights) highlight.setAttribute("data-tutorial-highlight", "");
    highlights[0]?.scrollIntoView({block: "nearest", inline: "nearest"});
    return heading;
  }

  function start(fromMenu) {
    if (tutorial.open) return;
    replay = fromMenu;
    index = 0;
    const heading = showStep();
    tutorial.showModal();
    heading.focus({preventScroll: true});
  }

  trigger.addEventListener("click", () => start(true));
  trigger.hidden = false;
  back.addEventListener("click", () => {
    index--;
    showStep().focus({preventScroll: true});
  });
  next.addEventListener("click", () => {
    if (index === steps.length - 1) {
      tutorial.close();
    } else {
      index++;
      showStep().focus({preventScroll: true});
    }
  });
  skip.addEventListener("click", () => tutorial.close());
  tutorial.addEventListener("close", () => {
    clearHighlights();
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // The replay control still works when browser storage is unavailable.
    }
    if (replay) trigger.focus({preventScroll: true});
  });

  try {
    if (!localStorage.getItem(storageKey)) start(false);
  } catch {
    // Leave the editor usable and the tour available from the menu.
  }
})();
