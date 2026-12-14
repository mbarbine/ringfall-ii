# Ringfall II 0.5.0 · Ultra

## Try a sequence

On current main, **Copy frame link** pauses a built-in scene on a whole tick. The link opens on that tick and camera, as in [Air surge, reverse, F 46](https://frwf2.ja1.io/?film=surge&frame=46&angle=reverse). If the browser blocks clipboard access, copy the selected URL. Local graphics and tuning still apply. Personal match replays stay local.

Try [Blood flow at F 74](https://frwf2.ja1.io/?film=wear&frame=74&angle=side) with blood and motion enabled. This frame is 13 ticks after the last strike. The renderer uses the contact poses at 35 and 61 to place the overlapping sprays. Stepping back and returning restores the drops and the spectators’ gestures without replaying any impact sounds. Long hair casts a shadow from the same bent shape as the visible hair.

Open **Film room** at the match desk. Select a shot, press Pause and use −1 or +1 to move by one simulation tick. Drag the playhead to rewind. Auto, Side, Reverse and High keep both heads in frame on standing facial strikes. Tight prioritizes the point of contact. Loop keeps a shot running. Auto speed eases through impact. Set ⅛×, ¼×, ½× or 1× for a constant speed. The same transport works on the best impact from a match. Turn on Sound to hear contact during playback. Seeking a still frame stays silent. Press **F2** to hide the overlays and again to restore them.

| Shot | Look for |
| --- | --- |
| [Dale](https://frwf2.ja1.io/?film=dale) | Shoulders settle, planted scoop, accelerated descent and deck response |
| [Mondo](https://frwf2.ja1.io/?film=mondo) | Separation between hands and thighs at release. Reverse shows the far arm. |
| [Hair drag](https://frwf2.ja1.io/?film=drag) | Roots follow the skull. Selected locks gather toward each hand then fall free. |
| [Punch](https://frwf2.ja1.io/?film=punch) | Pause where the guard opens. Compare the moment the receiver's head turns with contact. |
| [Blood flow](https://frwf2.ja1.io/?film=wear) | Repeated hits on one side, damp shirt, cast-off and delayed mat absorption |
| [Kick](https://frwf2.ja1.io/?film=kick) | The lead boot reaches the opponent at tick 23. |
| [Air surge](https://frwf2.ja1.io/?film=surge) | The King jumps out of a run into Switchback at tick 46. |
| [Crown Breaker](https://frwf2.ja1.io/?film=king) | The King plants and lands at tick 128. |
| [Whiplash Reversal](https://frwf2.ja1.io/?film=queen) | The Queen initiates from the opposite corner and lands at tick 113. |

These are short, local demonstrations recorded from the engine. Drag starts on the ground. The finishers start with full hype. No wins, unlocks, network seats or saved careers are created.

## Tune the presentation

Click **Fire / Ice** six times in succession on the desk, in Controls or on the replay strip. Leave less than 1.8 seconds between clicks. The sixth click opens **Admin mode**. This is a local settings panel with no server privileges. Changes persist in this browser. Reset tuning restores the defaults. Cinema preset replaces the full tuning profile with a slower one.

| Controls | Effect |
| --- | --- |
| Match speed and Punch speed | Multiply local presentation time. Standard hand exchanges start at 87% speed. The clock is shared by both wrestlers. Online and training keep their own timing. |
| Slam slow motion, Impact hold and Impact shake | Control the landing ramp, hit pause and camera recoil. Reduced motion takes priority over shake. |
| Impact volume | Set hits and their reflections from 0% to 160%, initially 110%. The speaker button in the match controls all audio. Open More on compact screens. Music and crowd keep their own levels. |
| Replay speed, Exposure and Replay framing | Adjust auto playback, light response and lens distance. Wider shots still protect the framing of both wrestlers. |
| Hair movement, Muscle definition, Vein detail, Sweat and Fabric wear | Adjust secondary motion, flex, skin relief and fabric stress. Performance graphics skips the extra hair geometry. |
| Blood flow and Mat stains | Default to 165% and 135%. Blood flow at zero hides bleeding and stains. Mat stains at zero clears the floor only. Controls → Blood and facial marks switches off all blood effects. |
| Ring gear and Optional ring tattoos | Shuffle uses the match seed, slot and wrestler so a replay keeps the same gear. Select Classic for Chad's opaque wrestling trunks and sleeveless top. Custom creations keep their own kit. |

The presentation keeps the archive meshes, portraits and materials. New thread geometry, jaw stubble, ink, muscle relief, highlights, fabric folds and opaque distressed seams work in the fitted skeleton's coordinates. This is real-time rendering with procedural detail. It does not include a new head scan, full cloth simulation or strand-to-body collision for each hair. Beards vary by wrestler. The compass tattoo is optional costume art.

### How the footage informed this pass

Seven reference crops from December 13 show dark, uniform hair, flat shirt splits and a release that needs to be examined from both sides. These are rectangular areas in the original crops, including any background. Brightness uses 0.2126 R + 0.7152 G + 0.0722 B on 8-bit channels. A dark sample is below 62. A strong horizontal step exceeds 16. These readings describe the supplied footage. They cannot establish depth or measure a 3D collision.

| Frame (PM) | Pixel bounds x, y | Observation |
| --- | --- | --- |
| 7:35:14 | 756–881, 539–657 | Hand area, 10th to 90th percentile brightness 81–198 |
| 7:35:21 | 902–1013, 355–431 | Hair beneath the wrap, 72.7% dark |
| 7:35:33 | 689–863, 321–455 | Grip area, 21–196 |
| 7:35:35 | 403–532, 283–362 | Damaged shirt, 129–234 |
| 7:36:43 | 22–124, 0–107 | Profile, 20–147 |
| 7:36:44 | 328–381, 70–256 | Side hair, 77% dark |
| 7:36:46 | 1040–1210, 433–522 | Shirt, 0.96% strong horizontal steps |

[Move list](breakneck.md) · [Deployment](operations.md) · [Release history](release-history.md)

## Front Royal block party

[Play the royal card](https://frwf2.ja1.io/?quick=royal). King of England starts on the left with the Queen on the right. The same two touring characters are the default selections on the desk. Choose a different wrestler in either corner to book a different pairing.

| Wrestler | Build and finish | Start here |
| --- | --- | --- |
| King of England | Powerhouse, Atlas base, Dale motion, Crown Breaker | Close the gap, build hype and use Action at close range. |
| Queen of England | Flyer, Chelsea base, Vex motion, Whiplash Reversal | Choose her in the left corner to play her. Run and jump, then press Kick or Fly. |

These two fictional FRWF wrestlers use the existing design format and original ring gear. Their finishes use the underlying roster moves. The civic event that inspired the billing was [Front Royal's April 30 block party](https://www.washingtonpost.com/dc-md-va/2026/04/30/charles-camilla-front-royal-visit/).

## Camera, lighting and the crowd

Cinema graphics uses a WebGL2 floating-point colour buffer when supported, reads depth to soften distant seats and rolls the highlights off after the lighting pass. Auto can drop the lens pass as the frame budget shrinks. Performance uses direct rendering. Film contrast, Background blur, Crowd energy and Backlight are independent controls. Dale's existing poster supplies luminance over the lower face and camouflage chest graphic. The live eye rig remains visible.

The gallery moves beyond the landing area. A spectator has a seeded body scale, shirt, favourite, tempo, reaction delay and level of enthusiasm. On a close escape, one section applauds and the other raises hands toward faces. A nearby crash makes the front row flinch. Seats in front of a fighter are culled from the final camera. The reduced motion option keeps the dynamic response subdued. The crowd still uses instanced models and simplified faces.

Long hair and its separate ribbons bend around approximate shapes fitted to the wrestler and the nearest opponent or active partner. Loose ends spread at the deck. This can still miss contact with limbs and props.

## Play Surge

At the wide **Rush** or **Royal** bell in local singles, tap Punch, Kick, Smack or Kung kick with the stick centred. With assist on, this runs into the chosen strike. Touch Punch or Kick during the entrance to skip straight to that move. A keyboard or gamepad press also carries through to the bell. Steering, Guard and explicit Run keep manual control. The opening shortcut ends as soon as the match clock starts. The opponent can still block or clash.

From 2.2 to 5.4 metres out in a local singles match, hold **Run** and press **Action**. Use **Shift + E** on the keyboard or push the touch stick to its rim while tapping Action. Steer across the other wrestler for a different line. Tap **Jump** before contact to take the aerial route. Choose Punch, Kick, Grab or Fly to change the attack. Without a choice, the assist uses the opponent’s posture, the opening seed and your last run. Guard or pull away to cancel the run.

After a clean knockdown, press one of these within 28 ticks. The follow-up still requires stamina, position and a prone opponent.

| Input | Follow-up |
| --- | --- |
| Punch | Elbow drop |
| Kick | Leg drop |
| Grab | Hair drag |
| Jump | Mount |
| Fly | Senton |

Surge selects among twenty running attacks and records the resulting ordinary commands for playback. It cools down for two seconds. Turn **Run + Action assist** off in Admin mode to use only manual combinations. Rooms, replays, the gym and training continue to use their own inputs.

## Save an opening

Open **Saved matchups** below the daily card. The desk remembers eight recent singles openings and up to six pinned favourites on this device. Play again keeps that seed and starting setup. New seed changes the draw. Copy link includes the names and designs of any created wrestlers in the URL fragment. Anyone you give the link to can see them. The recipient can review the shared card before starting. Unlocks, progress and commands stay local. A different series of moves can produce a different ending on the same seed.

## Front Royal after dark

The royal card opens at the spring below the Blue Ridge. Its light follows the wrestlers onto the apron as they grow into their new builds. Skip entrance for immediate play. Reduced motion bypasses the transformation. Turn Sound on at the desk for weighted landings, directional crowd responses and different mat, floor and rope sounds. The final camera checks seven pose landmarks per fighter and cuts away obstructing bystanders and scenery. Active props and a referee counting a fall stay visible.

The eight band shirts are original local designs. The crowd mixes individual reactions and different preferences with the FRWF recording. Costume and audience draws reuse the match seed. Lights and cutaways never decide contact or spend stamina.


The desk portraits are stills of the two game rigs, rendered with the same clothes, eyes and hair materials. Run `node tools/royal-portraits.mjs` with Playwright Chromium installed to regenerate them after a model change. The painted cloth and crown trim use separate profiles measured on each head. The home end now has a stand on either side of an open aisle and a Season One archive poster behind the ring.
