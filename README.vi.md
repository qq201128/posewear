<div align="center">

<br>

<img src="docs/logo.svg" width="64" alt="YIXU">

# YIXU

Đã sửa lỗi cú pháp MySQL `OFFSET` khi đồng bộ lịch sử, vẫn giữ 200 bản ghi mới nhất. Trang tài khoản hiển thị cả lỗi đồng bộ lịch sử, giữ hàng đợi cục bộ và cho phép thử lại. Hệ thống đã có đồng bộ lịch sử chỉ cần cập nhật API và giao diện, không cần migration bổ sung; xem [tài khoản](docs/accounts.md) để kiểm tra.

Mục “免费生图” trong quản trị cho phép cấu hình URL tương thích OpenAI, API key mã hóa, mô hình và số lượt miễn phí mỗi ngày cho từng tài khoản. Người đăng nhập mặc định dùng miễn phí và có thể chuyển sang dịch vụ riêng. Hạn mức đặt lại lúc 00:00 giờ Bắc Kinh; mỗi ảnh thành công trừ một lượt, yêu cầu thất bại hoàn lại lượt giữ chỗ. Xem [tự lưu trữ](docs/self-hosting.md) để nâng cấp và cấu hình.

Mô tả tự động lấy tư thế và góc máy từ ảnh tư thế, nhận dạng từ ảnh người và trang phục từ ảnh quần áo. Chế độ giảm chặn nhầm không còn thêm yêu cầu tư thế thư giãn. Bản đồ độ sâu vẫn là ảnh tham chiếu cho mô hình thông thường, không bảo đảm điều khiển bộ xương chính xác. Kiểm tra: `node tests/pose-guidance-regressions.js`.

Ảnh tham chiếu từ CDN đã cấu hình, gồm bản đồ độ sâu, được đọc qua đường dẫn tư liệu cùng nguồn của trang mà không cần đổi CORS của R2. Liên kết ảnh bên ngoài giữ URL gốc; lỗi tải được báo rõ. Xem [tự lưu trữ](docs/self-hosting.md). Kiểm tra: `node tests/material-download-regressions.js`.

Kết quả Studio dùng bố cục gọn ở giữa, hiện rõ sửa tiếp, tạo lại và tải xuống. Ảnh đã tạo, ảnh gốc và tư liệu có nhóm riêng; mặc định hiện ảnh đầy đủ, tùy chọn so sánh từ giữa và luôn có lối xem mô tả. Kiểm tra: `node tests/studio-result-regressions.js`.

Mô tả trong Studio có hàng riêng toàn chiều rộng, tự xuống dòng, tăng chiều cao và mở rộng để sửa. Tư liệu và tham số ở hàng dưới; bản nháp và tạo ảnh dùng cùng văn bản. Kiểm tra: `node tests/studio-composer-regressions.js`.

Tài khoản hỗ trợ đăng ký, đăng nhập bằng tên người dùng/mật khẩu và tùy chọn đăng nhập, liên kết Linux DO. Quản trị viên cấu hình thông tin ứng dụng tại “登录设置”; cần chạy di chuyển cơ sở dữ liệu trước khi nâng cấp. Xem [tài liệu tài khoản](docs/accounts.md). Không hiển thị nút Google và Apple chưa được tích hợp.

Liên kết tài khoản hiện có giữ quyền 18+ và dữ liệu cũ; tài khoản Linux DO mới vẫn cần gửi đơn. Trang quản trị dùng một bảng phân trang và khung chi tiết, lọc theo danh tính, IP, ngày tạo và trạng thái. Ghi IP đăng ký, thời gian/IP/phương thức/trình duyệt và số lần đăng nhập thành công; không tạo giả IP lịch sử. Chạy migrate trước và sao lưu cả pw_member_logins.

Trang tài khoản khách trên máy tính dùng hai cột gọn ở giữa: đăng nhập/đăng ký bên trái, API, tùy chọn nội dung và liên kết cá nhân xếp dọc bên phải; nhãn nhập luôn hiện, hình minh họa và công tắc nhỏ hơn. Kiểm tra: `node tests/account-guest-regressions.js`.

Trang đã đăng nhập căn giữa tối đa 1248px, thanh bên 168px và ảnh đại diện 56px. Tài khoản, bảo mật, tùy chọn, liên kết và tư liệu có trang nội dung riêng; chỉ trang đang chọn chiếm chiều cao, dùng thanh điều hướng ngang trên điện thoại. Trạng thái API ở Tài khoản; đổi mật khẩu và liên kết Linux DO ở Bảo mật, truy cập 18+ ở Tùy chọn; tư liệu chỉ tải khi mở. Kiểm tra: `node tests/account-member-regressions.js` và `node tests/account-oauth-regressions.js`.

“Của tôi” mở trực tiếp trang cá nhân. Mục yêu thích, đã xem gần đây và lịch sử tạo ảnh luôn có trong điều hướng nội bộ của khu vực cá nhân; hỗ trợ bốn ngôn ngữ, điện thoại, bàn phím và lịch sử trình duyệt. Kiểm tra: `node tests/personal-navigation-regressions.js`.

Tư liệu 18+ mặc định bị ẩn và không thể sử dụng. Khi đăng nhập, mở “Tài khoản → Tùy chọn → Quyền truy cập nội dung”; khách trên điện thoại mở “Cài đặt hệ thống” trước. Thanh đầu trang không còn nút 18+. Cần đăng nhập, xác nhận tuổi, được quản trị viên phê duyệt và chủ động bật. Cờ cục bộ và lịch sử không cấp quyền. Quản trị viên có thể duyệt, từ chối, thu hồi. Nâng cấp cần di chuyển DB và xuất bản lại; xem [tài khoản](docs/accounts.md).

Tư thế và tư thế chiều sâu dùng chung phân loại nhạy cảm, kể cả dữ liệu cũ thiếu cờ. Mỗi thư viện có 98 tư liệu công khai; 190 tư liệu cần được duyệt và chủ động bật. Triển khai bản sửa phải xuất bản lại danh mục và chỉ mục quyền ảnh.

**Thư viện ảnh tham chiếu & studio sáng tạo trên trình duyệt cho vẽ, nhiếp ảnh và tạo ảnh AI**

12 thư viện chọn lọc · Hơn 5.700 tư liệu tham chiếu · Prompt song ngữ Trung & Anh · Dùng với tư cách khách, tùy chọn đồng bộ tài khoản.

[![Demo dự án gốc](https://img.shields.io/badge/demo-posewear.pages.dev-ff2442?style=flat)](https://posewear.pages.dev/)
[![12 thư viện](https://img.shields.io/badge/libraries-12%20%C2%B7%205%2C700%2B-111111?style=flat)](#tổng-quan-12-thư-viện)
[![GitHub release](https://img.shields.io/github/v/release/atuizz/posewear?style=flat&color=111111)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/atuizz/posewear?style=flat&color=111111)](https://github.com/atuizz/posewear/stargazers)

**[Demo dự án gốc](https://posewear.pages.dev/)** · [Điểm nổi bật](#điểm-nổi-bật) · [12 thư viện](#tổng-quan-12-thư-viện) · [Cách tạo ảnh](#ba-cách-tạo-ảnh) · [Chạy cục bộ](#chạy-cục-bộ) · [简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [Nhật ký thay đổi](CHANGELOG.md)

<br>

<img src="docs/banner.jpg" alt="Chân dung + tư thế + trang phục = kết quả" width="900">

<sub>Ví dụ do AI tạo bằng chân dung, tư thế và trang phục từ PoseWear làm tham chiếu. Quyền hình ảnh nguồn thuộc về các tác giả gốc; xem mục Nguồn và giấy phép bên dưới.</sub>

</div>

> [!NOTE]
> YIXU là bản tùy biến độc lập từ [PoseWear](https://github.com/atuizz/posewear). Các liên kết trang web bên dưới trỏ đến bản demo gốc. Xem bản này cục bộ bằng `npm start`; chưa triển khai tên miền sản xuất mới.

## Không gian YIXU

Phong cách, tỷ lệ và số lượng trong Studio dùng chung giao diện hộp chọn của ứng dụng. Tỷ lệ/số lượng hỗ trợ phím mũi tên, đầu/cuối, xác nhận, hủy và nhấp ngoài; thích ứng ngôn ngữ, giao diện và màn hình. Giá trị hiện có vẫn dùng cho bản nháp và tạo ảnh. Chạy `node tests/studio-choices-regressions.js`, thêm `--preview` để chụp trang thật.

Mười hai liên kết thư viện và số lượng nằm dưới đầu trang, đánh dấu trang hiện tại và cuộn ngang trên điện thoại. Liên kết Thư viện trở lại thư viện vừa xem trong phiên; bỏ menu phân nhóm và giữ tên thư viện hiện tại dưới dạng tiêu đề. Bộ lọc chân dung và sắp xếp thư viện dùng hộp chọn của ứng dụng với màu thương hiệu, góc bo, giao diện sáng/tối, bàn phím, hủy, nhấp ngoài và đồng bộ dữ liệu thật. Kiểm tra: `tests/library-navigation-regressions.js`, `tests/library-controls-regressions.js`.

Các trang dùng chung điều hướng Thư viện, Studio và Tài khoản, đầu trang 78px từ 1024px và tên thư viện hiện tại trên điện thoại. Trở lại từ Studio khôi phục tìm kiếm, bộ lọc, sắp xếp và vị trí cuộn. Tìm kiếm ở trang làm việc/tài khoản mở bảng lệnh; hộp thoại giữ quyền bàn phím, ảnh xem trước khớp ảnh tải xuống và thoát toàn màn hình khi chuyển trang hoặc về máy tính. Xem [kiểm tra luồng giao diện](docs/ui-flow-audit.md); chạy `node tests/ui-flow-regressions.js`.

Ở màn hình tối đa 1023px, bản `22`–`24` định hình thư viện hai cột với bộ lọc thật và thanh tư liệu cố định, Studio với cài đặt/xem trước điện thoại/bảng tham chiếu, cùng thẻ tài khoản, số liệu thật và cài đặt mở rộng. Giữ bản nháp, ảnh tải lên, kết quả và cùng bộ điều khiển tài khoản/API/ngôn ngữ/giao diện/18+ khi đổi chế độ hoặc về máy tính. Thành viên và thông báo chưa mở, được ghi rõ và vô hiệu hóa. Chạy `node tests/mobile-ui-regressions.js` cho sáu kích thước, bốn ngôn ngữ, điều hướng, tạo ảnh và phục hồi lỗi; `--preview` chụp danh mục thật.

Hộp xem ảnh lớn, cài đặt API, bảng lệnh, luyện phác họa, tìm kiếm rỗng và xác nhận tuổi/quyền riêng tư theo bản `16`–`21`. Giữ góc ảnh thật, công cụ thu gọn và bản nháp; buổi luyện đầu mặc định hai phút mỗi ảnh; gợi ý tìm kiếm lấy từ danh mục đang được phép xem. Hai hộp tuổi và quyền riêng tư mở riêng, chính sách đầy đủ mở rộng ngay trong hộp, giữ quy tắc lưu tài khoản/cục bộ. Chạy `node tests/ui-16-21-regressions.js` cho chín kích thước, bốn ngôn ngữ và giao diện (`--preview` chụp danh mục thật); `node tests/ui-16-21-state-regressions.js` kiểm tra bộ đếm, lỗi, hủy và khôi phục trạng thái.

Giỏ tham chiếu và bộ chọn theo `14-tray.png`, `15-picker.png`: giỏ toàn chiều rộng phía dưới, ảnh thu nhỏ và công cụ thu gọn; hộp chọn giữa màn hình với sáu cột, lọc trang phục, xóa ảnh đã chọn và nút hoàn tất ở trên/dưới. Giữ danh mục thật, chuyển thư viện và giới hạn Studio, hỗ trợ bốn ngôn ngữ, giao diện và điện thoại. Chạy `node tests/reference-overlays-regressions.js`; thêm `--preview` để chụp trang cục bộ.

Studio trống tại `#studio` khớp `07-studio-empty.png`: khung nền nhạt, hình minh họa gốc, hai nút chọn tư liệu và thanh soạn một dòng trên máy tính. Menu phong cách mở cài đặt đầy đủ; thêm tư liệu chuyển về bảng với cùng điều khiển và bản nháp. Chạy `node tests/studio-empty-regressions.js` để kiểm tra tám độ rộng, bốn ngôn ngữ và chuyển trạng thái; thêm `--preview` để chụp trang cục bộ.

Bảng Studio dùng thẻ gọn hiện tên/danh mục thật, căn giữa khi ít ảnh và xếp bốn cột khi nhiều ảnh (hai cột trên điện thoại). Nút thêm luôn hiện phía trên, ô bên cạnh ảnh dẫn trực tiếp tới người/trang phục/tư thế/tư liệu khác; thanh nhập cũng hiện nhãn và số lượng. Thêm tư liệu giữ prompt, góc nhìn, bản nháp, xuất PNG và tạo ảnh; màn hình thấp có thể cuộn tới ô nhập nhiều dòng. Chạy `node tests/studio-board-regressions.js` cho tám độ rộng, bốn ngôn ngữ, thêm liên tiếp và tập trung; dùng `--preview` để chụp trang thật.

Kết quả studio theo `09-studio-result.png`: thanh thao tác trên cùng, ảnh so sánh ở giữa, dải ảnh gốc/kết quả/tham chiếu và nút trở lại chỉnh sửa. Một kết quả vẫn có dải ảnh. Hỗ trợ bốn ngôn ngữ, giao diện sáng/tối và di động. Chạy `node tests/studio-result-regressions.js` để kiểm tra tám kích thước và thao tác; `--preview` kiểm tra trang cục bộ bằng ảnh thử nghiệm.

Trang đã xem `#recent` theo `06-recent.png`, gồm đầu trang, nút xóa, bốn cột ảnh ngang và chân thẻ ảnh tham chiếu/thời gian/menu. Giữ thứ tự xem thật, tìm kiếm, chi tiết, yêu thích, thêm giỏ, xóa và hoàn tác. Hỗ trợ bốn ngôn ngữ, giao diện tối và hai cột di động. Chạy `node tests/recent-regressions.js` để kiểm tra tám độ rộng và đồng bộ lưu trữ; `--preview` chụp lịch sử xem thật cục bộ.

Trang yêu thích căn giữa tối đa 1280px, thao tác gọn và bốn cột ảnh (ba trên máy tính bảng, hai trên điện thoại). Lọc theo người, trang phục, tư thế, bối cảnh/đồ vật đã lưu thật và ẩn danh mục trống. Khi chưa lưu, hiện hai lối duyệt thư viện/nhập yêu thích, vô hiệu xuất/xóa. Giữ tìm kiếm, chi tiết, sao chép, giỏ, sao lưu, hoàn tác, tách tài khoản và quyền 18+. Chạy `node tests/favorites-regressions.js` cho tám độ rộng/bốn ngôn ngữ; thêm `--preview` để chụp trang thật.

Thư viện bối cảnh `#scene` theo `04-library-scene.png`, với đầu trang gọn, bộ lọc danh mục, thứ tự đề xuất và năm cột ảnh ngang. Thẻ hiển thị số ảnh thật; “Khác” giữ bộ lọc phân loại gốc, bộ ảnh và góc máy. Giữ chi tiết, yêu thích, sao chép và thêm giỏ; hỗ trợ bốn ngôn ngữ, giao diện sáng/tối và hai cột trên điện thoại. Chạy `node tests/scene-library-regressions.js` để kiểm tra tám độ rộng và thao tác; thêm `--preview` để chụp trang thật cục bộ.

Thư viện chân dung `#portrait` dùng chung tiêu đề, mô tả, thanh công cụ gọn và hàng lọc loại đầu với thư viện tư thế chiều sâu. Bộ lọc thêm và chế độ lưới/danh sách nằm trong phần lọc mở rộng. Giữ sáu cột ảnh dọc và thanh chọn nổi; ảnh chỉ vào giỏ sau khi xác nhận. Bộ lọc dùng dữ liệu và prompt thật. Chạy `node tests/portrait-library-regressions.js` cho tám độ rộng, bốn ngôn ngữ và thao tác; thêm `--preview` để chụp trang thật.

Thư viện tư thế dùng chung thanh công cụ gọn, bộ lọc bộ ảnh và số nhóm/ảnh với thư viện tư thế chiều sâu. Chọn hàng loạt, sắp xếp, ký họa và ngẫu nhiên luôn hiện; giữ sáu cột ảnh và đầu trang chung. Ảnh và số lượng dùng dữ liệu thật. Chạy `node tests/pose-library-regressions.js` để kiểm tra tám độ rộng; thêm `--preview` để chụp trang cục bộ đang chạy.

Thẻ tư thế và tư thế chiều sâu đều luôn hiện tên cùng mô tả thật; điện thoại giữ tên và danh mục. Tên dài được rút gọn để không chồng lên thẻ bên cạnh.

Thư viện trang phục `#costume` dùng chung tiêu đề, mô tả và thanh công cụ gọn; luôn hiện hàng danh mục đầu, nhóm trang phục, bảng màu và loại nằm trong phần lọc mở rộng. Chọn ngẫu nhiên và hàng loạt luôn hiện; giữ năm cột ảnh vuông, sao yêu thích, sao chép, chọn tư liệu và thử đồ. Chạy `node tests/costume-library-regressions.js` để kiểm tra tám độ rộng, bốn ngôn ngữ và thao tác; thêm `--preview` để chụp trang cục bộ.

Điều hướng trên cùng và thư viện toàn chiều rộng. Chuyển mười hai thư viện qua liên kết trực tiếp và trở lại thư viện từ đầu trang, căn tiêu đề, bộ lọc và lưới ảnh trong nội dung. Tư liệu đã chọn xuất hiện trong thanh gọn phía dưới. Studio có vùng vẽ toàn chiều rộng và khu vực nhập ở dưới, gom lối chọn tư liệu, prompt và điều khiển tạo ảnh. Chi tiết tư liệu và cài đặt nâng cao chỉ mở khi cần. Bộ mẫu hiển thị ảnh đầy đủ. Điện thoại chuyển giữa chỉnh sửa và xem trước. Giao diện công khai đã làm đẹp theo bản thiết kế (đỏ thương hiệu, bo góc thẻ, lớp phủ), vẫn giữ yêu thích, lịch sử, API, ngôn ngữ và giao diện.

Luồng chính: chọn tư liệu trong thư viện, thêm vào bảng tư liệu rồi chọn Tạo ảnh để chỉnh và tạo. Chọn thêm tư liệu giữ ảnh tải lên, prompt tự nhập, cài đặt và vị trí duyệt. Tạo nhanh là mục tùy chọn được thu gọn trong bảng tư liệu.

[Thiết kế và tương thích](DESIGN.md) · [YIXU preview](docs/yixu-workspace.png)

![YIXU workspace](docs/yixu-workspace.png)

---

Lịch sử tạo ảnh `#history` theo `10-history.png`, gồm năm cột ảnh ngang, thống kê thật trên thiết bị và thao tác hàng loạt. Giữ lọc, tải xuống, sao chép, chi tiết, tạo lại, xóa và hoàn tác, giới hạn 200 bản ghi, bốn ngôn ngữ, giao diện sáng/tối và hai cột di động. Khi trống, dùng bố cục căn giữa giới hạn chiều rộng như mục yêu thích, tiêu đề trang và thẻ gọn với biểu tượng nét, chữ cỡ thường cùng nút mở Studio. Ẩn công cụ hàng loạt và sửa gạch chân chọn nhầm Studio; lỗi đọc dữ liệu vẫn hiện thông báo và nút thử lại. Chạy `node tests/history-regressions.js` để kiểm tra tám độ rộng và thao tác; `--preview` chụp bản ghi thử trong phiên riêng.

## Điểm nổi bật

### Trình xem tham chiếu cho họa sĩ · So sánh kéo màn Phác thảo × Bản đồ độ sâu

<p align="center">
  <img src="docs/lightbox-en.jpg" alt="Trình xem lớn với so sánh kéo màn phác thảo và bản đồ độ sâu kèm lưới bố cục" width="900">
</p>

Mỗi tư thế đều có cặp **phác thảo nét vẽ** và **bản đồ độ sâu** trùng khớp từng góc chụp. Nhấn vào mã thẻ để lật tại chỗ, hoặc mở xem lớn để dùng thanh công cụ kiểm tra chuyên dụng cho vẽ:

- **`Z` / Nhấp đúp ảnh**: phóng to 2× và kéo tự do để soi nếp vải, bàn tay và phối cảnh khớp
- **`H` Lật ngang**: lật gương ngay lập tức để kiểm tra trọng tâm và tỷ lệ đối xứng cơ thể
- **`G` Lưới bố cục**: chuyển vòng giữa lưới 1/3 và trục tâm đỏ + lưới chia tư
- **`B` Kiểm tra sắc độ xám & Bảng màu tự động**: chuyển đen trắng để kiểm tra sáng tối, đồng thời tự trích xuất tối đa 5 mã màu `#HEX` chủ đạo từ ảnh màu (nhấn để sao chép)
- **`V` So sánh kéo màn**: kéo rèm trực tiếp giữa bản phác thảo và bản đồ độ sâu cùng góc chụp

---

### Studio sáng tạo · Bảng tham chiếu đánh số & Thử đồ ảo

<p align="center">
  <img src="docs/yixu-studio.png" alt="YIXU Studio với vùng vẽ toàn chiều rộng và khu vực nhập bên dưới" width="900">
</p>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/home-en.jpg" alt="Thư viện trang phục với bộ lọc ô màu trực quan"><br>
      <b>Lọc ô màu trực quan × Prompt song ngữ</b><br>
      <sub>Lọc trang phục bằng chấm màu thực tế; khi sao chép thẻ đơn hay cả bộ đều tự kèm liên kết ảnh đúng góc đã chọn.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/dark-en.jpg" alt="Giao diện tối và không gian làm việc nổi"><br>
      <b>Nền tối × Không gian làm việc nổi</b><br>
      <sub>Vừa duyệt vừa gom tư liệu không bị gián đoạn, chỉnh prompt và tạo ảnh ngay trong thanh nổi cuối màn hình.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/mobile-en.jpg" alt="Duyệt và lật thẻ trên điện thoại"><br>
      <b>Tối ưu cảm ứng trên di động</b><br>
      <sub>Lật tư thế, đổi góc chụp, chọn tư liệu, tạo ảnh và xem lại lịch sử gọn gàng ngay trên điện thoại.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Bảng đánh số khớp prompt · Xuất bảng PNG một chạm</b><br>
      Mỗi thẻ hiển thị thứ tự gửi (<code>1 / 2 / 3</code>) và góc chụp khớp với <code>image 1 / 2 / 3</code> trong prompt. Hỗ trợ «Đổi bộ khác», xóa nhanh có hoàn tác và <b>xuất bảng tham chiếu ghép PNG độ phân giải cao</b> cho Midjourney, Kling, PureRef hoặc chia sẻ nhóm.
    </td>
    <td width="50%" valign="top">
      <b>Luyện ký họa toàn màn hình (Gesture Studio)</b><br>
      Vào thẳng buổi luyện tập không xao nhãng từ danh sách đang lọc — hẹn giờ <code>30s / 60s / 2m / 5m</code>, số lượng <code>5 / 10 / 20 / Không giới hạn</code>, âm báo tùy chọn, lật ngang / lưới / đen trắng / đổi độ sâu và bảng tổng kết có thể nhấn xem lại.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Lịch sử cục bộ & Truy vết ảnh tham chiếu</b><br>
      Toàn bộ ảnh tạo ra được lưu trong IndexedDB của trình duyệt, hỗ trợ lọc theo chế độ (Thử đồ / Tạo ảnh), tìm prompt hoặc mô hình, xem lại dải ảnh tham chiếu đã dùng trong trình xem lớn, tải đơn lẻ hoặc xuất ZIP hàng loạt.
    </td>
    <td width="50%" valign="top">
      <b>Bảng lệnh toàn cục (⌘K) & Bộ chọn nhanh</b><br>
      Nhấn <code>⌘K</code> / <code>Ctrl+K</code> ở bất kỳ đâu để nhảy nhanh tới 12 thư viện, tìm kiếm, mở luyện ký họa hay đổi giao diện; bộ chọn trong Studio có lọc danh mục, «Chỉ xem yêu thích» và kéo-thả tải ảnh nhân vật/trang phục.
    </td>
  </tr>
</table>

---

## Tổng quan 12 thư viện

| Nhóm | Thư viện | Số lượng | Điểm nổi bật |
| :--- | :--- | :---: | :--- |
| **Tư thế** | Tư thế · Tư thế độ sâu | `288` × 2 | Phác thảo và bản đồ độ sâu đi theo cặp đúng góc chụp, lật tại chỗ & kéo màn so sánh |
| **Nhân vật** | Chân dung · Biểu cảm · Kiểu tóc | `1.499` / `95` / `122` | Chân dung hư cấu CC0, biểu cảm ICT-FaceKit phân cấp cường độ, nhiều biến thể màu tóc |
| **Trang phục** | Trang phục · Trang phục anime · Cổ phục | `1.407` / `1.760` / `57` | Lọc theo ô màu và món đồ, bao phủ trang phục đời thường, anime và trang phục cổ đại |
| **Bối cảnh & Vật dụng** | Bối cảnh · Ánh sáng · Đạo cụ · Nội thất | `64` / `50` / `32` / `41` | Đa góc nhìn, hoàn thiện không gian, nguồn sáng, đạo cụ cầm tay và bày trí |

---

## Ba cách tạo ảnh

| Cách dùng | Phù hợp khi | Cơ chế hoạt động |
| :--- | :--- | :--- |
| **API Key đám mây** | Muốn dùng ngay các mô hình chỉnh sửa đa ảnh mạnh nhất | Hỗ trợ OpenAI, Gemini, Seedream hoặc bất kỳ relay tương thích OpenAI / Gemini / xAI nào. Gửi trực tiếp từ trình duyệt hoặc qua proxy của trang (relay tùy chỉnh hỗ trợ `http`/`https` và mọi cổng). |
| **Engine cục bộ** | Ưu tiên riêng tư tuyệt đối, không tốn phí API | Kết nối trực tiếp **ComfyUI** hoặc **stable-diffusion.cpp** (`sd-server`) chạy trên máy của bạn — ảnh không rời khỏi thiết bị. Hỗ trợ workflow đơn ảnh dựng sẵn và workflow ComfyUI đa ảnh tùy chỉnh. [Hướng dẫn thiết lập →](docs/local-engines.md) |
| **AI Agent (MCP)** | Giao cho Codex / Claude tự tìm ảnh tham chiếu | Kèm máy chủ MCP stdio chỉ đọc và Skill chọn ảnh để agent tự tra cứu 12 thư viện, chọn đúng góc chụp và lắp prompt kèm đường dẫn ảnh. [Tài liệu MCP →](mcp/README.md) |

```sh
# Kết nối MCP cục bộ (ví dụ với Codex)
codex mcp add posewear -- node "$PWD/mcp/server.mjs"
```

> Sau khi kết nối, chỉ cần hỏi: «Tìm một tư thế ngồi góc nghiêng kèm một bộ đồ mùa xuân, gửi mình prompt và đường dẫn ảnh tham chiếu.»

---

## Chạy cục bộ

Yêu cầu **Node.js 24 và Go 1.27.4+**. Xem trước khách không cần cơ sở dữ liệu; tài khoản và quản trị dùng MySQL cùng Redis:

```sh
git clone https://github.com/atuizz/posewear.git
cd posewear
npm ci
npm start
```

Mở `http://127.0.0.1:8787/`. Duyệt thư viện, lưu yêu thích và sao chép prompt đều không cần tài khoản hay API Key; danh mục công khai được nạp ở lần mở đầu và hình ảnh tải theo nhu cầu.

- **Tài khoản tùy chọn**: đăng ký và đăng nhập bằng tên người dùng và mật khẩu, không cần email. Khách vẫn dùng được các tính năng cũ.
- **Trang cá nhân**: trang khách cung cấp đăng nhập, API, tùy chọn và nội dung cá nhân; trang đã đăng nhập dùng bố cục thanh bên gọn ở giữa, thông tin tài khoản thật, trạng thái đồng bộ/API, giao diện và ngôn ngữ dùng chung, liên kết cá nhân. Giữ Linux DO, đổi mật khẩu, đăng xuất, nhập dữ liệu và thử lại đồng bộ. API đã cấu hình không đồng nghĩa kết nối đã được kiểm tra. Đồng bộ mục yêu thích, tư liệu và tùy chọn; mã hóa khóa API. Google/Apple chưa được tích hợp.
- **Tư liệu của tôi**: tải ảnh người, trang phục và tư thế cần đăng nhập, lưu vào tài khoản để dùng trên nhiều thiết bị và chỉ chủ sở hữu được sử dụng. Quản trị viên có thể xem, tải xuống và vô hiệu hóa; tư liệu đã gỡ vẫn được giữ trên máy chủ. JPG/PNG/WebP được chuyển thành ảnh WebP chuẩn, giữ bản gốc và các trường dữ liệu có thể sửa; tư thế có một góc angles. Ảnh lưu trên volume riêng tư. Chạy migrate rồi cập nhật API, giao diện và quản trị; ảnh cục bộ cũ không tự di chuyển.
- **Đồng bộ lịch sử tạo ảnh**: ảnh kết quả, ảnh tham chiếu và tham số được đồng bộ khi đăng nhập, gồm di chuyển bản ghi cũ của tài khoản, xóa/hoàn tác và hàng đợi ngoại tuyến. Giữ 200 bản ghi mới nhất, hiển thị lỗi và thử lại. Lịch sử tạo ảnh của khách và lịch sử duyệt lưu cục bộ. Xóa dữ liệu trình duyệt không xóa đám mây. Sao lưu `pw_generation_history` và `history-media`. Kiểm tra: `node tests/history-sync-regressions.js`.

Cấu hình MySQL, Redis và các biến bí mật trước khi chạy migration và khởi tạo quản trị viên. Xem [tự triển khai](docs/self-hosting.md) và [API tài khoản](docs/accounts.md).

<details>
<summary><b>Phím tắt thường dùng</b></summary>

| Phím | Chức năng |
| :---: | :--- |
| `⌘K` / `Ctrl+K` | Mở bảng lệnh toàn cục (chuyển thư viện, tìm kiếm, luyện ký họa, cài đặt) |
| `/` | Đưa con trỏ vào ô tìm kiếm |
| `R` | Chọn ngẫu nhiên một tư liệu |
| `T` | Chuyển giao diện sáng / tối (dùng được cả trong thư viện và trình xem lớn) |
| `L` | Đổi ngôn ngữ mô tả tư liệu (Trung / Anh) |
| `1` – `9` | Nhảy nhanh giữa các thư viện |
| `←` `→` / `↑` `↓` | Trình xem lớn: chuyển mục trước / sau, đổi góc chụp |
| `Z` / `H` / `G` / `B` / `V` | Trình xem lớn: phóng 2× / lật ngang / lưới bố cục / sắc độ xám / so sánh phác thảo & độ sâu |
| `Space` | Luyện ký họa: tạm dừng / tiếp tục đồng hồ |
| `F` / `A` / `C` / `S` | Trình xem lớn: yêu thích / thêm vào bộ / sao chép prompt / sao chép liên kết chia sẻ |
| `Esc` | Đóng trình xem lớn, luyện ký họa, bảng lệnh hoặc hộp thoại |

</details>

---

## Phát triển & Kiểm thử

**JS thuần + Gin-Vue-Admin (Go / Vue 3) + MySQL / Redis + R2**. Dựng trang, xử lý ảnh, SEO và công cụ tư liệu đều dùng Go, không cần Python. Triển khai cùng miền bằng Linux Docker; xuất bản bản nháp từ trang quản trị. Xem [hướng dẫn](docs/self-hosting.md). GVA giữ giấy phép [Apache-2.0](backend/LICENSE.upstream).

```sh
# Bộ kiểm thử hồi quy ngoại tuyến (không cần kho ảnh gốc)
npm run test:offline

# Bộ kiểm thử toàn trang (chạy cùng bản xem trước cục bộ hoặc staging)
npm test
```

Phiên bản hiện tại **v1.4.0** (2026-11-25) · [Xem toàn bộ nhật ký thay đổi](CHANGELOG.md)

---

## Nguồn và giấy phép

Mã nguồn, văn bản giao diện và kịch bản dựng phát hành theo giấy phép [MIT](LICENSE): cho phép tự triển khai, phát triển tiếp, đóng gói ứng dụng hoặc vận hành thương mại — **với một điều kiện duy nhất: không sử dụng tên PoseWear, không mạo danh dự án chính thức và ghi rõ nguồn**.

Bản quyền hình ảnh tách biệt với giấy phép mã nguồn: một số thư viện nguồn dưới đây hạn chế sử dụng thương mại hoặc phân phối lại. Hãy tự liên hệ xác nhận quyền với tác giả gốc trước khi dùng cho mục đích thương mại.

| Thư viện | Nguồn & Giấy phép |
| :--- | :--- |
| Tư thế, tư thế độ sâu, trang phục, trang phục anime | ギア / [@giaaibusi](https://x.com/giaaibusi) — vui lòng liên hệ tác giả trước khi dùng thương mại hoặc đăng lại. [Phác thảo](https://ai-pose-gallery.pages.dev/) · [Độ sâu](https://ai-pose-depth-gallery.pages.dev/) · [Trang phục](https://ai-costume-gallery.pages.dev/) · [Trang phục anime](https://ai-costume-anime-gallery.pages.dev/) |
| Chân dung | Chân dung AI hư cấu của @agi_aibusi (CC0); tác giả mong không sao chép hàng loạt nguyên trạng. [AI Portrait Gallery](https://ai-portrait-gallery.pages.dev/) |
| Kiểu tóc & một phần trang phục anime | たき AI / CharaDB — nhãn CC0, ảnh tải trực tiếp từ trang gốc. [CharaDB](https://charadb-2fi.pages.dev/) |
| Biểu cảm | WaveSpeed AI Emotion Gallery; mô hình đầu ICT-FaceKit (© USC Institute for Creative Technologies, MIT) |
| Cổ phục, bối cảnh, ánh sáng, đạo cụ, nội thất | Shisei / wquguru (CC0 1.0) |

<div align="center">

<br>

<sub>Lấy cảm hứng từ <a href="https://github.com/wzc520pyfm/gen-ai-pose-image">gen-ai-pose-image</a> và <a href="https://github.com/paipiange/nvzhuang">nvzhuang</a> — xin chân thành cảm ơn.</sub>

</div>
