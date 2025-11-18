// IMPORTANT: replace API_BASE with your Cloudflare Worker URL after publishing the Worker
const API_BASE = "https://REPLACE_WITH_YOUR_WORKER.workers.dev"; // <- update after deploying worker
const IMAGE_TRIGGER_WORDS = ["draw","generate","create","show","image","picture"];
const chatEl = document.getElementById("chat");
const form = document.getElementById("inputForm");
const entry = document.getElementById("entry");

let last_topic = null;

function appendBubble(sender, text){
  const d = document.createElement("div");
  d.className = `bubble ${sender === "you" ? "you" : "bot"}`;
  d.textContent = text;
  chatEl.appendChild(d);
  chatEl.scrollTop = chatEl.scrollHeight;
  return d;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const txt = entry.value.trim();
  if (!txt) return;
  appendBubble("you", txt);
  entry.value = "";

  const containsImageTrigger = (s) => IMAGE_TRIGGER_WORDS.some(w => s.toLowerCase().includes(w));

  // Image flow
  if (containsImageTrigger(txt)){
    appendBubble("bot", "Generating image...");
    const pollProxy = `${API_BASE}/api/image?prompt=` + encodeURIComponent(txt);
    // remove last bot message after small delay and show image
    setTimeout(() => {
      // remove last bot bubble
      const bots = Array.from(chatEl.querySelectorAll(".bubble.bot"));
      if (bots.length) bots[bots.length-1].remove();
      const wrap = document.createElement("div");
      wrap.className = "bubble bot imgWrap";
      const a = document.createElement("a");
      a.href = "https://image.pollinations.ai/prompt/" + encodeURIComponent(txt);
      a.target = "_blank";
      const img = document.createElement("img");
      img.src = pollProxy;
      img.alt = txt;
      a.appendChild(img);
      wrap.appendChild(a);
      chatEl.appendChild(wrap);
      chatEl.scrollTop = chatEl.scrollHeight;
    }, 800);
    last_topic = null;
    return;
  }

  // done flow for full answer
  if (txt.toLowerCase() === "done"){
    if (!last_topic){
      appendBubble("bot", "I don't have a previous topic — ask me something first.");
      return;
    }
    appendBubble("bot", "Thinking...");
    const resp = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({message: last_topic, mode: "answer"})
    }).then(r => r.json());
    const bots = Array.from(chatEl.querySelectorAll(".bubble.bot"));
    if (bots.length) bots[bots.length-1].remove();
    appendBubble("bot", resp.reply || "[No response]");
    last_topic = null;
    return;
  }

  // default hint flow
  appendBubble("bot", "Thinking...");
  const resp = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({message: txt, mode: "hint"})
  }).then(r => r.json());
  const bots = Array.from(chatEl.querySelectorAll(".bubble.bot"));
  if (bots.length) bots[bots.length-1].remove();
  appendBubble("bot", resp.reply || "[No response]");
  appendBubble("bot", "Type 'done' when you're ready for the full answer.");
  last_topic = txt;
});