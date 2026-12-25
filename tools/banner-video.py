# Video -> 19 frame aligned filmstrip (30 Hz). Coordinates relative to shadow.
import cv2 as c,numpy as np,os,sys
v=c.VideoCapture(os.getenv("MP")); v.set(1,288)
centers=[36,36,36,36,36,35,34,33,32,31,31,31,32,31,30,29,28,27,26]
ground=[98,99,98,99,99,100,100,100,100,100,101,101,101,102,102,102,101,101,100]

refs = []
for i in range(19):
    ok, frame = v.read()
    if not ok:
        raise RuntimeError(f"Missing video frame {288+i}")
    y = int(574+(i-12)*2.38)-56+ground[i]-96
    x = 161+centers[i]-36
    refs.append(frame[y:y+108, x:x+80])
v.release()
refs.append(np.zeros_like(refs[0]))
sheet = np.vstack([np.hstack(refs[i:i+5]) for i in range(0,20,5)])
if not c.imwrite(os.path.join(sys.argv[1], "reference.png"), sheet):
    raise RuntimeError("Cannot write reference.png")
