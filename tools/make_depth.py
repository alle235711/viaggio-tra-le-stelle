#!/usr/bin/env python3
"""
Mappa di profondità (INVENTATA, illustrativa) per il ritaglio intorno a un puntino.

  python tools/make_depth.py --src weic2216b.tif --id testa-pilastro --cx 7300 --cy 4900

Passi:
  1. maschera della colonna, semi-automatica: la polvere dei pilastri non è blu, lo sfondo sì
     (B - (R+G)/2 basso = polvere). Soglia + eliminazione di stelle/spike + riempimento dei buchi.
     Il risultato (più eventuali ritocchi a mano in tools/masks/<id>.edits.json) viene SALVATO in
     tools/masks/<id>.mask.png e committato: rilanciare lo script riusa quella maschera.
  2. distance transform dentro la maschera → colonna «gonfiata»: sezione semicircolare,
     più spessa al centro e sottile ai bordi, p = sqrt(1-(1-min(D/Rc,1))^2).
  3. un dettaglio fine dalla luminosità della polvere (leggero rilievo).

Uscita public/depth/<id>.png, 1 texel = 2 px dell'immagine originale, canali:
   R = profilo di gonfiaggio p ∈ [0,1]     (z = A·p dentro la colonna)
   G = maschera morbida m ∈ [0,1]          (fuori dalla colonna: sfondo lontano, z = -B)
   B = dettaglio ∈ [0,1], 0.5 = neutro (anche fuori dalla colonna)
e public/depth/<id>.json con l'origine del ritaglio (px originali). Le quote A e B (in px
immagine) NON sono nel PNG: sono nei dati del percorso, così si regolano senza rigenerare.

ATTENZIONE: la forma 3D è un'invenzione grafica; la foto non contiene informazione di profondità.
"""
import argparse, json, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
REGION = 4096      # px originali del contesto usato per maschera e distance transform
CROP = 2048        # px originali del ritaglio-texture
RC = 330.0         # raggio di gonfiaggio (px originali)


def load_region(src, cx, cy):
    im = Image.open(src); im.load()
    W, H = im.size
    x0 = int(np.clip(cx - REGION // 2, 0, W - REGION)); y0 = int(np.clip(cy - REGION // 2, 0, H - REGION))
    x0 -= x0 % 2; y0 -= y0 % 2
    reg = np.asarray(im.crop((x0, y0, x0 + REGION, y0 + REGION)))
    small = cv2.resize(reg, (REGION // 2, REGION // 2), interpolation=cv2.INTER_AREA)
    return small, x0, y0, W, H


def auto_mask(small):
    f = small.astype(np.float32)
    blu = f[..., 2] - 0.5 * (f[..., 0] + f[..., 1])
    bs = cv2.GaussianBlur(blu, (0, 0), 3.0)
    m = bs < 10
    lab, n = ndi.label(m)
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool); keep[1:] = sizes > 6000          # via stelle e spike
    m = keep[lab]
    inv = ~m
    lab, n = ndi.label(inv)
    sizes = ndi.sum(inv, lab, range(1, n + 1))
    fill = np.zeros(n + 1, bool); fill[1:] = sizes < 20000          # buchi luminosi dentro la colonna
    m = m | fill[lab]
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    return cv2.GaussianBlur(m.astype(np.float32), (0, 0), 3.0) > 0.5


def apply_edits(mask, edits_path, x0, y0):
    """edits.json: {"add": [[[x,y],...]], "remove": [[[x,y],...]]} con coordinate in px dell'immagine originale."""
    if not os.path.exists(edits_path):
        return mask
    ed = json.load(open(edits_path))
    m = mask.astype(np.uint8)
    for key, val in (("add", 1), ("remove", 0)):
        for poly in ed.get(key, []):
            pts = np.array([[(x - x0) / 2, (y - y0) / 2] for x, y in poly], np.int32)
            cv2.fillPoly(m, [pts], val)
    return m.astype(bool)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--id', required=True)
    ap.add_argument('--cx', type=float, required=True)
    ap.add_argument('--cy', type=float, required=True)
    ap.add_argument('--regen-mask', action='store_true')
    ap.add_argument('--out', default='public/depth')
    ap.add_argument('--masks', default='tools/masks')
    a = ap.parse_args()

    small, x0, y0, W, H = load_region(a.src, a.cx, a.cy)
    mpath = os.path.join(a.masks, f'{a.id}.mask.png')
    if os.path.exists(mpath) and not a.regen_mask:
        mask = np.array(Image.open(mpath)) > 0
        print('maschera riusata da', mpath)
    else:
        mask = apply_edits(auto_mask(small), os.path.join(a.masks, f'{a.id}.edits.json'), x0, y0)
        os.makedirs(a.masks, exist_ok=True)
        Image.fromarray((mask * 255).astype(np.uint8)).save(mpath, optimize=True)
        print('maschera salvata in', mpath)

    # distance transform in px ORIGINALI (1 px della regione = 2 px originali)
    D = ndi.distance_transform_edt(mask, sampling=2.0).astype(np.float32)
    t = np.clip(D / RC, 0, 1)
    p = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))
    p = cv2.GaussianBlur(p, (0, 0), 3.0)                            # leviga la cresta della medial axis
    # maschera morbida: il bordo ripido sarebbe una falesia di triangoli stirati
    m_soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 4.0)
    # dettaglio fine: luminosità della polvere, passa-basso
    luma = small.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    luma = cv2.GaussianBlur(np.minimum(luma, 200.0), (0, 0), 6.0)
    mu = luma[mask].mean() if mask.any() else luma.mean()
    sd = luma[mask].std() + 1e-3 if mask.any() else 1.0
    detail = np.where(mask, np.clip(0.5 + 0.25 * (luma - mu) / sd, 0, 1), 0.5)

    # ritaglio: CROP px originali centrati sul puntino, allineati alla griglia 2x della regione
    cx0 = int(round(a.cx - CROP / 2)); cy0 = int(round(a.cy - CROP / 2))
    cx0 = int(np.clip(cx0, 0, W - CROP)); cy0 = int(np.clip(cy0, 0, H - CROP))
    cx0 = x0 + 2 * round((cx0 - x0) / 2); cy0 = y0 + 2 * round((cy0 - y0) / 2)
    i0, j0, n = (cx0 - x0) // 2, (cy0 - y0) // 2, CROP // 2
    assert 0 <= i0 and 0 <= j0 and i0 + n <= REGION // 2 and j0 + n <= REGION // 2, 'ritaglio fuori dalla regione'
    sl = (slice(j0, j0 + n), slice(i0, i0 + n))
    out = np.stack([p[sl], m_soft[sl], detail[sl]], -1)
    os.makedirs(a.out, exist_ok=True)
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(a.out, f'{a.id}.png'), optimize=True)
    json.dump({'id': a.id, 'cropX0': cx0, 'cropY0': cy0, 'cropSize': CROP, 'depthSize': n, 'inflateRadius': RC,
               'imageWidth': W, 'imageHeight': H}, open(os.path.join(a.out, f'{a.id}.json'), 'w'), indent=1)
    # controllo visivo (non committato): ritaglio con il profilo
    print('ritaglio', cx0, cy0, 'colonna nel ritaglio: %.0f%%' % (100 * mask[sl].mean()))


if __name__ == '__main__':
    main()
