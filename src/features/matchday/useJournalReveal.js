import { useEffect } from "react";

export default function useJournalReveal(journal) {
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const root = journal.current;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = "";
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    function observeSections() {
      for (const section of root.querySelectorAll("[data-journal-reveal]:not([data-arrived])")) observer.observe(section);
    }
    observeSections();
    const mountedSections = new MutationObserver(observeSections);
    mountedSections.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); mountedSections.disconnect(); };
  }, [journal]);
}
