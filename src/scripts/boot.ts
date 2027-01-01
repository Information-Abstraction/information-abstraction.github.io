import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

function drawChains(): void {
  gsap.utils.toArray<SVGPathElement>(".chain-stroke").forEach((path, index) => {
    const length = path.getTotalLength();
    gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
    gsap.to(path, {
      strokeDashoffset: 0,
      duration: 1.35,
      delay: 0.12 + index * 0.06,
      ease: "power2.out",
    });
  });

  gsap.fromTo(
    ".chain-node",
    { scale: 0, transformOrigin: "50% 50%" },
    {
      scale: 1,
      duration: 0.7,
      stagger: 0.05,
      delay: 0.2,
      ease: "back.out(1.6)",
    },
  );

  gsap.to(".chain-rail-left", {
    y: 12,
    duration: 7.5,
    yoyo: true,
    repeat: -1,
    ease: "sine.inOut",
  });
  gsap.to(".chain-rail-right", {
    y: -14,
    duration: 8.4,
    yoyo: true,
    repeat: -1,
    ease: "sine.inOut",
  });
}

function bindProgress(): void {
  const bar = document.querySelector<HTMLElement>(".read-progress span");
  if (!bar) return;

  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    bar.style.transform = `scaleX(${progress})`;
  };

  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
}

export function boot(): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  bindProgress();
  if (reduce) {
    document.documentElement.classList.add("motion-off");
    return;
  }

  document.documentElement.dataset.motion = "on";

  try {
    ScrollTrigger.config({ ignoreMobileResize: true });
    gsap.context(() => {
      const glyphs = gsap.utils.toArray<HTMLElement>("[data-title] .glyph");
      if (glyphs.length) {
        gsap.fromTo(
          glyphs,
          { autoAlpha: 0, y: 28 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.9,
            stagger: 0.045,
            delay: 0.08,
            ease: "power3.out",
          },
        );
      }

      gsap.utils.toArray<HTMLElement>("[data-rise]").forEach((el, index) => {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 18 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 1.05,
            delay: 0.18 + index * 0.08,
            ease: "power3.out",
          },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 24 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.95,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>(".contents-body h1, .contents-body h2, .contents-body > p, .contents-body li").forEach((el) => {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 16 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 92%",
              once: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-rule]").forEach((el) => {
        gsap.fromTo(
          el,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 1.05,
            ease: "power2.inOut",
            scrollTrigger: {
              trigger: el,
              start: "top 90%",
              once: true,
            },
          },
        );
      });

      drawChains();
    }, document.body);

    void document.fonts.ready.then(() => {
      ScrollTrigger.refresh();
    });
  } catch (error) {
    console.error(error);
    document.documentElement.classList.add("motion-off");
  }
}
