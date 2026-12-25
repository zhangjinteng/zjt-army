"""Extract only local 30 Hz crops. Frame numbers are zero based."""
import json
import pathlib
import sys
import cv2 as cv

v = cv.VideoCapture(sys.argv[1])
assert v.isOpened() and abs(v.get(cv.CAP_PROP_FPS)-30)<.01 and v.get(3)==432
out = pathlib.Path('tools/samples')
out.mkdir(exist_ok=True)
index = {}


def clip(name, start, length, x, y, dx=0, dy=0, fit=None, track=None, note='局部对照'):
    for kind, window in [('fit',fit),('check',(start,x,y,dx,dy))]:
        if not window:
            continue
        n, u, w, du, dw = window
        v.set(1,n)
        raw = bytearray()
        for i in range(length):
            ok, frame = v.read()
            assert ok
            a,b = track[i] if track else (round(u+i*du), round(w+i*dw))
            region = frame[b-24:b+24,a-32:a+32]
            assert region.shape == (48,64,3)
            raw.extend(region.tobytes())
        (out/(name+'-'+kind+'.bgr')).write_bytes(raw)
    index[name] = dict(start=start,length=length,fit=fit and fit[0],row=len(index),note=note)
    if track:
        index[name]['track'] = track


clip('0-walk',672,12,212,574,-.16,-.58,(660,214,581,-.16,-.58))
clip('1-walk',812,12,262,541,.19,-.82,(800,260,548,.19,-.65))
clip('2-walk',1462,12,244,521,.42,-.72,(1450,239,530,.42,-.72))
clip('0-attack',1325,24,296,532,fit=(1276,296,532,0,0))
clip('1-attack',956,17,265,488,note='邻兵遮挡 · 观察「目」的轨迹')
clip('2-attack',1533,20,254,510,fit=(1493,253,509,0,0))
for g, (start,length,x,y) in enumerate([(1299,18,296,532),(948,8,265,488),(1513,17,254,510)]):
    clip(f'{g}-idle',start,length,x,y,note='两次动作间的停顿')
# Follow the victim for impacts. The blade view uses the preceding, unobstructed slash.
for g,(start,x,y) in enumerate([(1350,260,418),(954,241,442),(1495,286,467)]):
    clip(f'{g}-impact',start,19,x,y,note='目标视角 · 多人同时交战')
for g,(n,x,y) in enumerate([(1021,154,394),(5839,79,370),(1790,140,358)]):
    clip(f'{g}-hurt',n-5,18,x,y,note='受击闪白与墨色恢复')
for g,(n,x,y) in enumerate([(1035,152,390),(1994,280,345),(5354,266,339)]):
    clip(f'{g}-fall',n-5,42,x,y,note='阵亡与残墨 · 局部遮挡')
# Track one member of each group, including the first steps after landing.
tracks = [
    (555,[(187,670),(195,649),(201,634),(209,628),(218,629),(225,636),(232,641),(231,654),
          (231,655),(231,654),(230,643),(229,639),(229,637),(229,637),(228,640),(228,643)]),
    (668,[(187,660),(202,627),(210,619),(226,610),(240,611),(254,621),(269,635),(276,643),
          (276,645),(275,645),(275,641),(275,640),(276,637),(276,638),(276,640),(276,643)]),
    (1088,[(136,660),(143,640),(148,629),(155,628),(161,633),(166,642),(165,643),(165,644),
           (165,644),(164,641),(164,637),(163,635),(164,633),(164,635),(164,638),(163,639)])
]
for g,(start,track) in enumerate(tracks):
    clip(f'{g}-spawn',start,len(track),0,0,track=track,note='跟随单兵 · 出场后转入行走')
(out/'index.json').write_text(json.dumps(index,ensure_ascii=False,indent=2))
