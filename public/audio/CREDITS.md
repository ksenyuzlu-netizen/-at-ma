# Ses örnekleri — kaynak ve lisans

Bu klasördeki tüm dosyalar **CC0 1.0 (kamu malı)** lisanslıdır. Atıf gerekmez; kayıt amaçlı listelenmiştir.

**Kaynak paket:** npm `@fastmotion/sfx@0.7.0` (`npm pack @fastmotion/sfx`)
**Asıl kaynak:** "SFX Kit by Wyzowl" — https://github.com/wyzowl/sfx-kit (commit `92780e7ab0cdfb557497a988089c47f46e8c7412`)
**Lisans kanıtı:**
- paketin `package.json` → `"license": "MIT AND CC0-1.0"` (kod MIT, sesler CC0)
- paketin `README.md` → "Sounds: CC0 1.0 (`LICENSE-SOUNDS`), free for any use with no credit needed."
- paketin `LICENSE-SOUNDS` → Creative Commons CC0 1.0 Universal tam metni
- paketin `sounds.json` → `"source": { "name": "SFX Kit by Wyzowl", "license": "CC0-1.0" }`

**İşleme:** FLAC → mono, 44.1 kHz; baştaki sessizlik kırpıldı (−60 dB), sona 30 ms fade, tepe −1 dBFS'e normalize, MP3 (LAME, 96 kbps; `applause`/`rumble` 80 kbps). Toplam ≈ 370 KB.
Motor her örneği prosedürel katmanlarla birlikte kullanır ve örnek yüklenemezse tamamen prosedürel yedeğe düşer.

| Dosya | Orijinal (sounds/…) | Motorda kullanım |
|---|---|---|
| whoosh_a.mp3 | whooshes/whoosh-medium-soft.flac | whoosh, unpossess |
| whoosh_b.mp3 | whooshes/whoosh-slow-soft.flac | whoosh, shadow_return, core_shatter |
| whoosh_c.mp3 | whooshes/whoosh-medium-medium.flac | whoosh, unpossess |
| rwhoosh.mp3 | reverse-whooshes/reverse-whoosh-medium-soft.flac | shadow_tear |
| rwhoosh_long.mp3 | reverse-whooshes/reverse-whoosh-long-soft.flac | possess, stinger reveal |
| slam.mp3 | cinematic-hits/cinematic-slam-big.flac | door_slam, stinger shock |
| metal_big.mp3 | cinematic-hits/cinematic-metal-big.flac | gate_heavy, core_crack |
| drum_big.mp3 | cinematic-hits/cinematic-drum-big.flac | impact_big, catch, core_shatter, stinger shock |
| boom.mp3 | booms-and-bass/boom-hit-strong.flac | core_shatter, stinger reveal |
| rumble.mp3 | booms-and-bass/bass-rumble-medium.flac | stinger dread |
| thud.mp3 | impacts/impact-heavy-firm.flac | thud |
| thud_deep.mp3 | impacts/impact-deep-hard.flac | death_fall |
| cloth_a.mp3 | foley/foley-fabric-slide.flac | cloth, catch |
| cloth_b.mp3 | foley/foley-fabric-touch.flac | cloth, land, catch, pickup |
| paper_a.mp3 | foley/foley-paper-touch.flac | shadow_tear, photo_piece |
| paper_b.mp3 | foley/foley-paper-slide.flac | shadow_return |
| glass.mp3 | foley/foley-glass-touch.flac | jar_clink, glass_break, core_shatter |
| splash.mp3 | everyday-props/props-splash.flac | splash |
| drip.mp3 | everyday-props/props-drip.flac | water_drip (döngü) |
| applause.mp3 | celebration/celebration-applause-big.flac | applause_distant (eski film filtresiyle) |
| latch.mp3 | mechanical/mechanical-latch-heavy.flac | lever, door_open, door_slam |
| ratchet.mp3 | mechanical/mechanical-ratchet-heavy.flac | lever |
| lock.mp3 | mechanical/mechanical-lock-heavy.flac | truck_door |
| shimmer.mp3 | shimmers/shimmer-short-soft.flac | photo_piece, shadow_return, light_burst, stinger release |

## Kenney — Impact Sounds & RPG Audio (CC0 1.0, kenney.nl)

Kaynak: https://kenney.nl/assets/impact-sounds ve https://kenney.nl/assets/rpg-audio — lisans: Creative Commons Zero (CC0).
Kırpıldı, mono 44.1 kHz, −1 dBFS'e normalize edildi, 80 kbps mp3.

| dosyalar | kaynak grup | kullanım |
|---|---|---|
| st_dirt0–9.mp3 | RPG Audio footstep (dirt/gravel) | toprak ayak sesi, iniş |
| st_grass0–4.mp3 | Impact Sounds footstep_grass | ot ayak sesi |
| st_wood0–4.mp3 | Impact Sounds footstep_wood | ahşap ayak sesi |
| st_conc0–4.mp3 | Impact Sounds footstep_concrete | beton/metal ayak sesi |
| st_carpet0–4.mp3 | Impact Sounds footstep_carpet | halı ayak sesi (ev) |
| kcloth0–3.mp3 | RPG Audio cloth | cloth (tırmanma, tutunma) |
| kcreak0–2.mp3 | RPG Audio creak | ahşap gıcırtı |
| plank0–4.mp3 | Impact Sounds impactPlank | ahşap darbe |
| soft0–4.mp3 | Impact Sounds impactSoft | iniş gövde darbesi |
