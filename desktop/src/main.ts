import { invoke } from "@tauri-apps/api/core";

const DEFAULT_URL = "http://localhost:3000";

const form = document.querySelector<HTMLFormElement>("#server-form");
const input = document.querySelector<HTMLInputElement>("#server-url");
const status = document.querySelector<HTMLElement>("#server-status");
const button = document.querySelector<HTMLButtonElement>("#open-server");

function messageFrom(error: unknown): string {
  const raw = typeof error === "string" ? error : error instanceof Error ? error.message : "";
  const trimmed = raw.trim();
  if (!trimmed || /invoke|undefined|TypeError|NetworkError/i.test(trimmed)) {
    return "Impossible d'ouvrir Fricly. Vérifiez l'adresse, ou rouvrez l'application.";
  }
  return trimmed;
}

function setStatus(message: string, tone: "info" | "error" = "info") {
  if (!status) return;
  status.textContent = message;
  if (message) {
    status.setAttribute("data-tone", tone);
  } else {
    status.removeAttribute("data-tone");
  }
}

let pending = false;

async function connect(raw: string) {
  if (!input || !button || pending) return;
  const attempted = raw.trim();
  pending = true;
  button.disabled = true;
  setStatus("Connexion à Fricly…");
  try {
    const canonical = await invoke<string>("check_server", { url: attempted });
    if (input.value.trim() !== attempted) return;
    await invoke("open_server", { url: canonical });
  } catch (error) {
    setStatus(messageFrom(error), "error");
  } finally {
    pending = false;
    button.disabled = false;
  }
}

async function init() {
  if (!form || !input || !button) return;
  try {
    const saved = await invoke<string | null>("saved_server_url");
    if (saved) input.value = saved;
  } catch (error) {
    setStatus(messageFrom(error), "error");
    return;
  }
  const choose = new URLSearchParams(window.location.search).get("choose") === "1";
  if (choose) {
    input.focus();
    input.select();
    return;
  }
  // Focus the input so the user can change the address with the keyboard immediately.
  if (!choose) input.focus();
  await connect(input.value || DEFAULT_URL);
}

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (input) void connect(input.value);
});

void init();
