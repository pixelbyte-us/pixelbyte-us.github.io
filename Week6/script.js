// Interaction 1: Hide or show the trip details.
const tripDetails = document.querySelector("#trip-details");
const hideButton = document.querySelector("#hide-button");

hideButton.addEventListener("click", function () {
  tripDetails.hidden = !tripDetails.hidden;

  if (tripDetails.hidden) {
    hideButton.textContent = "Show trip details";
  } else {
    hideButton.textContent = "Hide trip details";
  }
});

// Interaction 2: Show a greeting based on the time.
window.addEventListener("load", function () {
  const hour = new Date().getHours();
  const greeting = document.querySelector("#greeting");

  if (hour < 12) {
    greeting.textContent = "Good morning! 🌅";
  } else if (hour < 18) {
    greeting.textContent = "Good day! ☀️";
  } else {
    greeting.textContent = "Good evening! 🌙";
  }
});

// Interaction 3: Click a list item to mark it packed.
const itemList = document.querySelector("#items-list");

itemList.addEventListener("click", function (event) {
  event.target.classList.toggle("packed");
});

// Interaction 4: Show or hide a packing tip.
const tipButton = document.querySelector("#tip-button");
const packingTip = document.querySelector("#packing-tip");

tipButton.addEventListener("click", function () {
  if (packingTip.hidden === true) {
    packingTip.hidden = false;
  } else {
    packingTip.hidden = true;
  }
});

// Interaction 5: Change the heading when the mouse moves over it.
const heading = document.querySelector("#packing-list h2");

heading.addEventListener("mouseover", function () {
  heading.textContent = "Ready to pack, Jimothy?";
  heading.classList.add("hover-heading");
});

heading.addEventListener("mouseout", function () {
  heading.textContent = "Jimothy's packing list";
  heading.classList.remove("hover-heading");
});
