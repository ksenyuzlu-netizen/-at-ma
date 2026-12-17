// Ses motoru yüklenemezse oyunun çökmemesi için sessiz yedek.
const H = { setPos() {}, setGain() {}, setParam() {}, stop() {} };
export class NullAudio {
  unlock() {} get ready() { return false; }
  setListener() {} setSpace() {} setAmbience() {} setAmbienceParam() {} setHeartbeat() {}
  footstep() {} land() {} breath() {} breathSignal() { return null; } breathState() { return null; } sfx() {} loop() { return H; } music() {} musicParam() {}
  stinger() {} resetScene() {} setOutputProfile() {} silence() {} restore() {} duck() {} setMaster() {} setPaused() {}
}
