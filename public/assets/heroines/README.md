# Heroine art

Drop portraits here at packaging time. Paths are referenced by the heroine data modules.

| File | Use |
| --- | --- |
| `char-01.webp` … `char-10.webp` | Main portrait (portrait orientation, about 1080×1920, subject's face in the upper third) |
| `char-XX-h1.webp` … `char-XX-h4.webp` | Optional heart-event art for stages 熟悉 / 心动 / 暧昧 / 恋人 |

Every image is optional. The UI probes each path and, if it is missing, renders a gradient placeholder with the heroine's initials. A missing image never shows a broken-image icon. Heart-event art falls back to the main portrait first, then to the placeholder.
