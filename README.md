# Crop Fix v2

Is update mein yeh fixes add kiye gaye hain taaki mobile par box move aur resize kisi bhi CSS/event override ke bawajood chale:

1. Capture phase (`capture: true`) pointer & touchmove listeners taaki parent container ya modal scroll/drag events box ko block na karein.
2. `!important` inline style updates (`style.setProperty(..., "important")`) taaki external stylesheets `left/top/width/height` ko lock na karein.
3. Live status bar (`Status: MOVING / RESIZING / x: y: w: h:`) jo screen par turant dikhata hai ki touch event register ho raha hai ya nahi.
