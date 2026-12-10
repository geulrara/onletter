const policyDialog = document.getElementById("policy-dialog");
const policyTitle = document.getElementById("policy-title");
const policyFrame = policyDialog.querySelector("iframe");

document.querySelectorAll(".footer-legal [data-policy]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !policyDialog.showModal) return;
    event.preventDefault();
    policyTitle.textContent = link.textContent;
    policyFrame.title = link.textContent;
    policyFrame.src = link.href;
    policyDialog.showModal();
  });
});

policyDialog.addEventListener("close", () => policyFrame.removeAttribute("src"));
