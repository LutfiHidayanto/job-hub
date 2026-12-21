// The profile part of the options page.
import {
  educationFromLines,
  educationToLines,
  experienceFromLines,
  experienceToLines,
  exportProfile,
  importProfile,
  loadProfile,
  parseProfile,
  saveProfile,
  stackFromText,
  stackToText,
  type Profile,
} from "./profile";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>("profileForm");
const message = $("profileMessage");
const TEXT = ["fullName", "email", "phone", "city", "github", "linkedin", "portfolio", "summary"] as const;

function fill(profile: Profile) {
  for (const name of TEXT) $<HTMLInputElement>(name).value = profile[name];
  $<HTMLInputElement>("stack").value = stackToText(profile.stack);
  $<HTMLTextAreaElement>("education").value = educationToLines(profile.education);
  $<HTMLTextAreaElement>("experience").value = experienceToLines(profile.experience);
}

function read(): Profile {
  return parseProfile({
    ...Object.fromEntries(TEXT.map((name) => [name, $<HTMLInputElement>(name).value])),
    stack: stackFromText($<HTMLInputElement>("stack").value),
    education: educationFromLines($<HTMLTextAreaElement>("education").value),
    experience: experienceFromLines($<HTMLTextAreaElement>("experience").value),
  });
}

async function run(action: () => Promise<string>) {
  try {
    message.textContent = await action();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Something went wrong";
  }
}

fill(await loadProfile());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void run(async () => {
    const profile = read();
    await saveProfile(profile);
    fill(profile);
    return "Profile saved.";
  });
});

$("export").addEventListener("click", () =>
  void run(async () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exportProfile(read())], { type: "application/json" }));
    link.download = "me.jobhub-profile.json";
    link.click();
    URL.revokeObjectURL(link.href);
    return "Exported. Keep the file out of the repo.";
  }),
);

const file = $<HTMLInputElement>("importFile");
$("importButton").addEventListener("click", () => file.click());
file.addEventListener("change", () =>
  void run(async () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (!chosen) return "";
    if (chosen.size > 200_000) throw new Error("That file is too large to be a profile");
    const profile = importProfile(await chosen.text());
    await saveProfile(profile);
    fill(profile);
    return "Profile imported and saved.";
  }),
);
