const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Theme
$("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = getComputedStyle(root).colorScheme === "dark"
    || (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch { /* the choice lasts for this page */ }
});

// The icon winks every five seconds while it is in view, and under the pointer.
{
  const icon = $("icon"), eye = icon.querySelector("g circle");
  const closed = { scale: "1.3 0.24", easing: "ease-out" };
  const wink = () => {
    if (still.matches || eye.getAnimations().length) return;
    eye.animate([{ scale: "1 1", easing: "ease-in" }, { ...closed, offset: 0.3 }, { ...closed, offset: 0.6 }, { scale: "1 1" }], 480);
  };
  icon.addEventListener("pointerenter", wink);
  let first, loop;
  new IntersectionObserver(([entry]) => {
    clearTimeout(first);
    clearInterval(loop);
    if (!entry.isIntersecting) return;
    first = setTimeout(() => {
      wink();
      loop = setInterval(wink, 5000);
    }, 1200);
  }, { threshold: 0.9 }).observe(icon);
}

// The map: a message goes straight to Marco, or waits in the home node until he is back.
{
  const map = $("map"), dot = $("dot"), send = $("send"), power = $("power");
  let on = true, waiting = false;

  const say = (key) => { $("mapText").textContent = map.dataset[key]; };
  const place = ({ x, y }) => { dot.setAttribute("cx", x); dot.setAttribute("cy", y); };

  function travel(id) {
    const path = $(id), length = path.getTotalLength(), time = still.matches ? 0 : 900;
    dot.classList.add("on");
    return new Promise((done) => {
      const start = performance.now();
      const step = (now) => {
        const t = time ? Math.min(Math.max((now - start) / time, 0), 1) : 1;
        place(path.getPointAtLength(length * (1 - (1 - t) ** 2)));
        if (t < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }

  async function run(action) {
    send.disabled = power.disabled = true;
    await action();
    send.disabled = waiting;
    power.disabled = false;
  }

  send.addEventListener("click", () => run(async () => {
    await travel(on ? "direct" : "toHome");
    waiting = !on;
    say(on ? "direct" : "waiting");
  }));

  power.addEventListener("click", () => run(async () => {
    on = !on;
    map.classList.toggle("off", !on);
    power.textContent = on ? map.dataset.off : map.dataset.on;
    if (on && waiting) {
      await travel("fromHome");
      waiting = false;
      say("delivered");
    } else {
      dot.classList.remove("on");
      say(on ? "idle" : "idleOff");
    }
  }));
}

// The signal: one chirp, and two in reply.
{
  let audio;

  function chirp(at) {
    for (let pulse = 0; pulse < 4; pulse++) {
      const start = at + pulse * 0.028, tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = 4300;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.005);
      gain.gain.linearRampToValueAtTime(0, start + 0.02);
      tone.connect(gain).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.025);
    }
  }

  const [call, reply] = $("signal").children;
  const flash = (mark) => {
    if (!still.matches) mark.animate([{ opacity: 1, scale: 1.08 }, {}], { duration: 260, easing: "ease-out" });
  };

  $("play").addEventListener("click", async ({ currentTarget: button }) => {
    button.disabled = true;
    try {
      audio ??= new AudioContext();
      await audio.resume();
      for (const at of [0, 0.75, 1]) chirp(audio.currentTime + 0.05 + at);
      flash(call);
      await wait(750);
      flash(reply);
      await wait(250);
      flash(reply);
      await wait(300);
    } finally {
      button.disabled = false;
    }
  });
}
