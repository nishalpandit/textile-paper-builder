const errorBox = document.getElementById('error');
const statusBox = document.getElementById('status');
const signupButton = document.getElementById('signup');
const loginButton = document.getElementById('login');
const cancelButton = document.getElementById('cancel');
async function refreshAccount() {
  try {
    const state = await window.textileAccount.getState();
    errorBox.textContent = state.error;
    errorBox.hidden = !state.error;
    statusBox.textContent = state.waiting ? 'ब्राउज़र में रजिस्ट्रेशन / लॉगिन पूरा करें। यह ऐप खुला रहने दें।' : '';
    signupButton.disabled = !state.configured || state.waiting;
    loginButton.disabled = !state.configured || state.waiting;
    cancelButton.hidden = !state.waiting;
    signupButton.classList.toggle('primary', !state.everSignedIn);
    loginButton.classList.toggle('primary', state.everSignedIn);
  } catch {
    errorBox.hidden = false;
    errorBox.textContent = 'अकाउंट सेवा नहीं खुल सकी। ऐप में कोई पेपर नहीं बदला गया है।';
  }
}
async function beginAccount(mode) {
  try {
    const result = await window.textileAccount.signIn(mode);
    if (result?.error) throw new Error(result.error);
    await refreshAccount();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  }
}
signupButton.addEventListener('click', () => beginAccount('signup'));
loginButton.addEventListener('click', () => beginAccount('login'));
cancelButton.addEventListener('click', async () => {
  await window.textileAccount.cancel();
  await refreshAccount();
});
window.textileAccount.onChange(refreshAccount);
void refreshAccount();
