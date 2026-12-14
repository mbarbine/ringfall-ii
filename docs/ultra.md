# Ringfall II 0.5.0 · Ultra

## Try a sequence

Open **Film room** at the match desk. Select a shot, press Pause and use −1 or +1 to move by one simulation tick. Drag the playhead to rewind. Auto, Side, Reverse, High and Tight change the camera. Loop keeps a shot running. Auto speed eases through impact. Set ⅛×, ¼×, ½× or 1× for a constant speed. The same transport works on the best impact from a match.

| Shot | Look for |
| --- | --- |
| [Dale](https://frwf2.ja1.io/?film=dale) | Shoulders settle, planted scoop, accelerated descent and deck response |
| [Mondo](https://frwf2.ja1.io/?film=mondo) | Separation between hands and thighs at release. Reverse shows the far arm. |
| [Hair drag](https://frwf2.ja1.io/?film=drag) | Roots follow the skull. Selected locks gather toward each hand then fall free. |
| [Punch](https://frwf2.ja1.io/?film=punch) | Pause where the guard opens. Compare the moment the receiver's head turns with contact. |
| [Blood flow](https://frwf2.ja1.io/?film=wear) | Repeated hits on one side, damp shirt, cast-off and delayed mat absorption |

These are short, local demonstrations recorded from the engine. Drag starts on the ground. The two finishers start with full hype. No wins, unlocks, network seats or saved careers are created.

## Tune the presentation

Click **Fire / Ice** six times in succession on the desk, in Controls or on the replay strip. Leave less than 1.8 seconds between clicks. The sixth click opens **Admin mode**. This is a local settings panel with no server privileges. Changes persist in this browser. Reset tuning restores the defaults. Cinema preset replaces the full tuning profile with a slower one.

| Controls | Effect |
| --- | --- |
| Match speed and Punch speed | Multiply local presentation time. Standard hand exchanges start at 87% speed. The clock is shared by both wrestlers. Online and training keep their own timing. |
| Slam slow motion, Impact hold and Impact shake | Control the landing ramp, hit pause and camera recoil. Reduced motion takes priority over shake. |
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

The gallery moves beyond the landing area. A spectator has a seeded body scale, shirt, favourite, tempo, reaction delay and level of enthusiasm. Seats in front of a fighter are culled from the final camera. The reduced motion option keeps the dynamic response subdued. The crowd still uses instanced models and simplified faces.
