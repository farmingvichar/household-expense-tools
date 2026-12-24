"use strict";

document.addEventListener("DOMContentLoaded", function () {
  var container = document.querySelector('[data-story-mode="true"]');
  if (!container) {
    return;
  }

  var splitTag = (container.getAttribute("data-story-split") || "H2").toUpperCase();
  var slides = [];
  var buffer = "";

  Array.from(container.children).forEach(function (node) {
    if (node.tagName === splitTag) {
      if (buffer.trim() !== "") {
        slides.push(buffer);
      }
      buffer = node.outerHTML;
    } else {
      buffer += node.outerHTML;
    }
  });

  if (buffer.trim() !== "") {
    slides.push(buffer);
  }

  if (slides.length < 2) {
    return;
  }

  var switchBar = document.createElement("div");
  switchBar.className = "story-switch-bar";
  switchBar.innerHTML =
    '<div class="story-switch-copy">' +
      '<span class="story-switch-title">Prefer tap-to-slide reading?</span>' +
      '<span class="story-switch-desc">Read this page step by step like a story, or keep scrolling below.</span>' +
    "</div>" +
    '<button type="button" class="story-open-btn">Story Mode →</button>';

  container.parentNode.insertBefore(switchBar, container);

  var overlay = document.createElement("div");
  overlay.className = "story-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Story mode reader");
  overlay.innerHTML =
    '<div class="story-dialog">' +
      "<div>" +
        '<div class="story-progress"></div>' +
        '<div class="story-topbar">' +
          '<span class="story-counter"></span>' +
          '<button type="button" class="story-close-btn" aria-label="Close story mode">✕</button>' +
        "</div>" +
      "</div>" +
      '<div class="story-stage"></div>' +
      "<div>" +
        '<div class="story-controls">' +
          '<button type="button" class="story-nav-btn story-prev-btn">← Back</button>' +
          '<button type="button" class="story-nav-btn story-next-btn">Next →</button>' +
        "</div>" +
        '<p class="story-key-hint">Desktop: Use ← → arrow keys or Spacebar • Esc to exit</p>' +
      "</div>" +
    "</div>";

  document.body.appendChild(overlay);

  var dialog = overlay.querySelector(".story-dialog");
  var progressEl = overlay.querySelector(".story-progress");
  var counterEl = overlay.querySelector(".story-counter");
  var stageEl = overlay.querySelector(".story-stage");
  var prevBtn = overlay.querySelector(".story-prev-btn");
  var nextBtn = overlay.querySelector(".story-next-btn");
  var closeBtn = overlay.querySelector(".story-close-btn");
  var openBtn = switchBar.querySelector(".story-open-btn");

    var currentIndex = 0;
  var touchStartX = 0;
  var ignoreSwipe = false;


  function render() {
    stageEl.style.animation = "none";
    void stageEl.offsetWidth;
    stageEl.style.animation = "";
    stageEl.innerHTML = slides[currentIndex];
    stageEl.scrollTop = 0;

    counterEl.textContent = "Slide " + (currentIndex + 1) + " of " + slides.length;

    progressEl.innerHTML = "";
    for (var i = 0; i < slides.length; i += 1) {
      var bar = document.createElement("span");
      bar.className = "story-progress-bar" + (i <= currentIndex ? " is-active" : "");
      progressEl.appendChild(bar);
    }

    prevBtn.disabled = currentIndex === 0;
    nextBtn.textContent = currentIndex === slides.length - 1 ? "Done ✓" : "Next →";
  }

  function openStory() {
    currentIndex = 0;
    overlay.classList.add("is-open");
    document.body.style.overflow = "hidden";
    render();
    nextBtn.focus();
  }

  function closeStory() {
    overlay.classList.remove("is-open");
    document.body.style.overflow = "";
    openBtn.focus();
  }

  function goNext() {
    if (currentIndex < slides.length - 1) {
      currentIndex += 1;
      render();
    } else {
      closeStory();
    }
  }

  function goPrev() {
    if (currentIndex > 0) {
      currentIndex -= 1;
      render();
    }
  }

  openBtn.addEventListener("click", openStory);
  closeBtn.addEventListener("click", closeStory);
  nextBtn.addEventListener("click", goNext);
  prevBtn.addEventListener("click", goPrev);

  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) {
      closeStory();
    }
  });

  document.addEventListener(
    "keydown",
    function (event) {
      if (!overlay.classList.contains("is-open")) {
        return;
      }

      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "Escape") {
        event.stopPropagation();
        closeStory();
      }
    },
    true
  );

    dialog.addEventListener(
    "touchstart",
    function (event) {
      var target = event.target;
      ignoreSwipe = Boolean(
        target && target.closest && target.closest(".tp-table-wrap, table")
      );
      touchStartX = event.changedTouches[0].screenX;
    },
    { passive: true }
  );

  dialog.addEventListener(
    "touchend",
    function (event) {
      if (ignoreSwipe) {
        ignoreSwipe = false;
        return;
      }
      var deltaX = event.changedTouches[0].screenX - touchStartX;
      if (deltaX < -50) {
        goNext();
      } else if (deltaX > 50) {
        goPrev();
      }
    },
    { passive: true }
  );
});
