## Summary
Cho phép quản trị viên tải lên, cập nhật và quản lý hình ảnh cho từng phòng trên hệ thống CMS. Những hình ảnh này sau đó sẽ được tự động đồng bộ và hiển thị trên trang web công khai để khách hàng có thể xem thực tế phòng trước khi đặt.

## User Stories / Jobs To Be Done
- Là một quản trị viên (Lễ tân/Quản lý), tôi muốn có thể tải lên một hoặc nhiều hình ảnh cho một phòng cụ thể sau khi tạo phòng, để tôi có thể làm cho thông tin phòng trở nên sinh động và trực quan hơn.
- Là một khách hàng truy cập website, tôi muốn nhìn thấy hình ảnh thực tế của từng loại phòng, để tôi dễ dàng đưa ra quyết định đặt phòng hơn.

## What The User Wants (Behavioral Outcomes)
- Trong trang Quản lý Phòng (CMS Admin), tại phần sửa thông tin phòng (hoặc quản lý chi tiết phòng), có một khu vực cho phép tải lên hình ảnh từ máy tính.
- Quản trị viên có thể xem trước các hình ảnh đã tải lên, có thể xóa bớt hình ảnh nếu tải nhầm.
- Trên trang chủ công khai của 23 Residence, tại mục Danh sách Phòng (RoomsSection), khi khách hàng xem phòng, ảnh hiển thị của phòng sẽ là ảnh vừa được quản trị viên tải lên (thay vì ảnh mẫu cứng trong code).

## Flow / State Diagram
```
[Admin: Quản lý Phòng] 
        |
        v
[Chọn "Sửa" phòng hoặc "Quản lý ảnh"] 
        |
        v
[Giao diện tải lên (Kéo thả/Chọn file)] --> [Xóa ảnh cũ (nếu có)]
        |
        v
[Upload ảnh lên Server/Cloud (ví dụ Cloudinary)]
        |
        v
[Lưu URL ảnh vào Database (Room.images)]
        |
        v
[Khách truy cập Homepage] -> [Section Phòng hiển thị ảnh từ Database]
```

## Acceptance Criteria (Testable Outcomes)
1. Trong CMS Admin, khi nhấn "Sửa" một phòng, quản trị viên thấy khu vực tải lên hình ảnh.
   - `proven by:` admin-upload-ui-exists
   - `strategy:` Agent-Probe
2. Quản trị viên có thể tải lên ít nhất 1 hình ảnh từ máy tính (JPG/PNG). Hình ảnh tải lên thành công và được lưu trữ (Upload service hoặc Local).
   - `proven by:` admin-can-upload-image
   - `strategy:` Agent-Probe
3. Trong CMS Admin, quản trị viên có thể xem danh sách các ảnh hiện tại của phòng và có nút "Xóa" từng ảnh.
   - `proven by:` admin-can-delete-image
   - `strategy:` Agent-Probe
4. Trên website công khai (Homepage > Danh sách Phòng), hình ảnh của phòng được lấy từ cơ sở dữ liệu thay vì placeholder tĩnh.
   - `proven by:` public-site-shows-dynamic-images
   - `strategy:` Agent-Probe

## Out Of Scope
- Quản lý thứ tự sắp xếp (drag and drop để đổi vị trí ảnh chính). Ở phiên bản này, ảnh đầu tiên trong danh sách sẽ được làm ảnh đại diện.
- Trình chỉnh sửa ảnh tích hợp (Cắt, Xoay, Lọc màu).
- Tải lên video phòng.

## Constraints
- Định dạng ảnh: Chỉ chấp nhận ảnh (JPEG, PNG, WebP).
- Dung lượng ảnh tối đa: 5MB/ảnh để đảm bảo tốc độ tải trang.
- Storage: Sử dụng Supabase Storage Bucket. Cần tạo bucket `rooms` trên Supabase, tích hợp upload qua `@supabase/supabase-js`.
- Prisma Schema: Model `Room` đã có trường `images String[]`.

## Open Questions
- Đã chốt: Sử dụng Supabase Storage Bucket để lưu trữ hình ảnh.

## Background / Research Findings
- Dựa trên Prisma schema, model `Room` đã được định nghĩa sẵn một trường `images String[]`, việc lưu trữ metadata đã sẵn sàng.
- Trang web hiện tại (RoomsSection.tsx) đang sử dụng một mảng tĩnh `rooms` với trường `image: '/images/rooms/standard.jpg'`. Cần sửa để fetch dữ liệu từ Database thay vì mock data.
- Người dùng yêu cầu luồng: Thêm cơ sở -> Thêm phòng -> Cập nhật ảnh phòng -> Hiển thị lên web.
