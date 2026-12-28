# Hướng dẫn chuẩn bị `archi-room.blend` & Xuất `.glb` chuẩn React Three Fiber (R3F)

## 1. Phân tích nhanh file `archi-room.blend` hiện tại

Qua kiểm tra trực tiếp file `archi-room.blend`, scene hiện có:
- **Tổng số object**: `501` (**466 Meshes**, 17 Lights, 7 Curves, 4 Fonts)
- **Tổng số polygons**: `164,233`
- **Materials**: `126` | **Images**: `15`
- **Tên object hiện tại**: đa phần là tên mặc định (`Cube.329`, `Cylinder.051`, `goox.003`, `nem.003`, `Plane.005`...)

> **Cảnh báo hiệu năng**: Nếu xuất thô 466 mesh và 126 material ra `.glb`, trình duyệt sẽ phải thực hiện **466+ draw calls** mỗi khung hình, dễ tụt FPS trên laptop thông thường. Ngoài ra, **12 Area Light**, **7 Curve** (`Main_Wire`, `NurbsPath.*`) và **4 Font** (`Text.*`) không tương thích trực tiếp với glTF nếu không xử lý trước.

---

## 2. Quy chuẩn đặt tên Mesh để R3F tự động bắt tương tác

Code khung trong `src/constants/meshNames.ts` được thiết kế để **tự động nhận diện** các mesh theo đúng tên dưới đây khi bạn đặt file vào `public/models/room.glb`:

| Nhóm | Tên Mesh / Empty trong Blender | Lưu ý Pivot (Origin) & Chức năng |
| :--- | :--- | :--- |
| **Tĩnh (Static)** | `Room_Static_Baked` | Gộp (`Ctrl + J`) toàn bộ tường, sàn cố định, kệ, đồ trang trí không chuyển động thành 1–3 mesh để giảm draw calls. |
| **Sàn di chuyển** | `Floor_Walkable` | Mesh phẳng đơn giản (có thể tách từ `goox.003`) dùng làm vùng bắt raycast click-to-move cho nhân vật. |
| **Kệ đĩa than** | `Vinyl_Slot_01`, `Vinyl_Slot_02`, `Vinyl_Slot_03`, `Vinyl_Slot_04` | Mỗi đĩa than trưng bày là 1 mesh riêng. Origin đặt ở **tâm đĩa**. |
| **Máy phát đĩa** | `Turntable_Body` | Thân máy tĩnh. |
| **Nắp máy phát** | `Turntable_Lid` | **Quan trọng**: Origin đặt đúng **bản lề phía sau** để xoay trục X khi mở/đóng nắp. |
| **Mâm xoay** | `Turntable_Platter` | **Quan trọng**: Origin đặt đúng **tâm trục xoay** để quay đều quanh trục Y (trong Three.js) / Z (trong Blender). |
| **Cần đọc đĩa** | `Turntable_Tonearm` | **Quan trọng**: Origin đặt đúng **khớp xoay gốc cần** để xoay ngang vào đĩa và hạ kim xuống. |
| **Màn hình TV** | `TV_Screen` | UV mở phẳng 0..1 (không bị lật/xoay) để R3F gắn ảnh bìa album hoặc `<video>` texture trực tiếp. |
| **Loa trái / phải** | `Speaker_L`, `Speaker_R` | Dùng lấy toạ độ phát âm thanh `PositionalAudio` chuẩn 3D. |
| **Ghế ngồi** | `Sofa_Seat` | Mesh ghế (hoặc Empty `Sofa_Seat_Anchor`) làm điểm nhân vật đi tới và ngồi thư giãn. |
| **Đèn bàn / LED** | `Lamp_Switch`, `Lamp_Shade`, `String_Lights` | Click vào `Lamp_Switch` để bật/tắt đèn ngủ & tăng/giảm emissive. |

---

## 3. Quy trình 6 bước chuẩn bị trong Blender trước khi Export

### Bước 1: Convert Curve & Font sang Mesh
- Chọn `Main_Wire*`, `NurbsPath*` và `Text*`.
- Nhấn `Object -> Convert -> Mesh` (nếu giữ lại hiển thị).

### Bước 2: Gộp (Join) các vật thể tĩnh để tối ưu Draw Calls
- Tách riêng các vật thể **có tương tác / chuyển động** (bảng mục 2) vào một Collection riêng tên `Interactive`.
- Toàn bộ đồ trang trí tĩnh (`apple`, `mug`, `reed_diffuser`, `xuong rong`, tường, kệ gỗ...) gom vào Collection `Static` rồi `Ctrl + J` (Join) theo nhóm chất liệu hoặc gộp chung sau khi Bake. Mục tiêu: giảm từ **466 meshes xuống < 25 meshes**.

### Bước 3: Áp dụng Transform & Kiểm tra Origin (Bắt buộc!)
- Chọn tất cả object -> `Ctrl + A -> All Transforms` (đặc biệt là Scale phải về `(1, 1, 1)`).
- Riêng các bộ phận xoay (`Turntable_Lid`, `Turntable_Platter`, `Turntable_Tonearm`):
  1. Vào Edit Mode, chọn cạnh bản lề hoặc đỉnh tâm xoay -> `Shift + S -> Cursor to Selected`.
  2. Quay lại Object Mode -> `Right Click -> Set Origin -> Origin to 3D Cursor`.

### Bước 4: Light Baking (Khuyên dùng cho phong cách Cozy)
1. Tắt/không export 17 đèn trong Blender (trừ khi bạn cần 1–2 PointLight động như đèn bàn).
2. Trong Cycles, Bake bản đồ **Combined** (hoặc **Diffuse + AO**) ra texture `2048x2048` (định dạng `.webp` hoặc `.jpg` chất lượng 85%).
3. Gán texture đã bake vào **Emission** (hoặc `MeshBasicMaterial` trong R3F) cho các phần tĩnh (`Room_Static_Baked`). Nhờ đó phòng giữ nguyên ánh sáng ấm áp, bóng đổ mềm từ Cycles mà GPU trình duyệt gần như không tốn chi phí tính bóng real-time!

### Bước 5: Tối ưu Texture & Material
- Giảm kích thước texture lớn về tối đa `1024x1024` (riêng Lightmap/Baked atlas dùng `2048x2048`).
- Chuyển ảnh sang `.webp` để giảm dung lượng file `.glb` từ ~20MB xuống còn ~2–4MB.
- Xoá các material thừa (`File -> Clean Up -> Unused Data-Blocks`).

### Bước 6: Xuất file `.glb` (Nén Draco)
Vào `File -> Export -> glTF 2.0 (.glb/.gltf)` với thiết lập:
- **Format**: `glTF Binary (.glb)`
- **Include**:
  - Bỏ chọn `Cameras` và `Punctual Lights` (ta sẽ setup Camera & Light trong R3F để chủ động bật/tắt đèn).
- **Transform**:
  - Tích `+Y Up` (mặc định chuẩn Three.js).
- **Data -> Mesh**:
  - Tích `Apply Modifiers`, `UVs`, `Normals`.
  - **Tích `Compression` (Draco)**:
    - Compression level: `6`
    - Position quantization: `14`, Normal: `10`, Texcoord: `12`.
- **Data -> Material**:
  - Images: `WebP` (nếu Blender 4+/5+ hỗ trợ) hoặc `JPEG`.

Lưu file xuất ra tại:
```text
public/models/room.glb
```

---

## 4. (Tùy chọn) Sinh component TypeScript tự động bằng `gltfjsx`

Sau khi đã đặt `public/models/room.glb`, bạn có thể chạy lệnh sau để xem danh sách toàn bộ node/material đã xuất và sinh type tự động:

```bash
npx gltfjsx public/models/room.glb --types --transform --out src/components/scene/GeneratedRoom.tsx
```
