# 衣序 YIXU · 版本记录 · Release notes · 更新履歴

## 2026-12-03 · MySQL 生成记录同步修复（未发布）

- 中文：修复保留查询只有 OFFSET 导致 MySQL 1064、生成记录上传回滚的问题；按时间和ID边界保留最近200条。个人中心同步状态纳入生成记录，错误与重试可见；增加真实MySQL上传、幂等、淘汰和隔离回归，以及浏览器错误恢复验证。
- English: fix MySQL 1064 and rolled-back history uploads caused by OFFSET without LIMIT; retain the latest 200 using a time/ID boundary. Account status includes history failures and retry. Add real MySQL upload, idempotency, retention and isolation tests plus browser recovery checks.
- 日本語：LIMIT のない OFFSET による MySQL 1064 と履歴保存のロールバックを修正。時刻・ID境界で最新200件を保持し、マイページに履歴同期エラーと再試行を反映。実MySQLとブラウザーの回帰検証を追加。
- Tiếng Việt: sửa MySQL 1064 và rollback tải lịch sử do OFFSET thiếu LIMIT; giữ 200 bản ghi mới nhất theo thời gian/ID. Trạng thái tài khoản phản ánh lỗi lịch sử và thử lại. Thêm kiểm thử MySQL thật và khôi phục trên trình duyệt.

## 2026-12-03 · 私有姿势与生成记录同步（未发布）

- 中文：登录用户可上传并复用私有姿势，后台统一转换和留存管理；账号生成图片、参考图和参数跨设备同步，原账号本机记录迁移，删除/撤销、离线队列、重试与账号隔离。游客记录留在本机，新增数据库迁移、媒体备份与同步状态说明。
- English: private pose uploads reuse standard conversion and admin retention. Member results, reference images and parameters sync across devices with existing-record migration, delete/undo, offline queue, retry and identity isolation. Guest records stay local; adds migration, media backups and sync status.
- 日本語：非公開ポーズのアップロード・共通変換・管理者保持を追加。生成画像・参考画像・パラメータの端末間同期、既存履歴の移行、削除・取消、オフライン待機と再試行に対応。ゲストは端末内保存、移行・バックアップ・同期表示を追加。
- Tiếng Việt: thêm tải tư thế riêng tư, chuyển ảnh chuẩn và quản trị lưu giữ. Đồng bộ kết quả, ảnh tham chiếu và tham số giữa thiết bị, di chuyển bản ghi cũ, xóa/hoàn tác, hàng đợi ngoại tuyến, thử lại và tách tài khoản. Khách lưu cục bộ; bổ sung migration, sao lưu và trạng thái đồng bộ.

## 2026-12-02 · 个人中心按标签分页（未发布）

- 中文：个人中心、账户安全、偏好设置、个人链接和我的素材改为独立内容页，未选中内容不再撑长页面；手机使用横向导航，素材按需加载，错误与同步操作保持可见。
- English: account, security, preferences, links and references now show separate content pages. Inactive content no longer extends the document; mobile uses horizontal navigation, references load on demand, and errors and sync actions stay visible.
- 日本語：マイページ・安全設定・環境設定・関連リンク・自分の素材を個別表示に変更。非表示の内容は高さに影響せず、スマホは横ナビ、素材は必要時に読込。エラーと同期操作を現在のページに表示。
- Tiếng Việt: tách tài khoản, bảo mật, tùy chọn, liên kết và tư liệu thành các trang nội dung riêng. Nội dung ẩn không kéo dài trang; điện thoại dùng thanh ngang, tư liệu tải khi mở, lỗi và thao tác đồng bộ luôn hiển thị.

## 2026-12-02 · 用户检索与登录记录（未发布）

- 中文：用户页合并为单表分页，增加身份/IP/创建日期筛选、详情和登录历史；记录注册IP、成功登录时间/IP/方式、浏览器及次数。Linux DO绑定保留原账号18+审批，新账号仍需申请；重复绑定防重，历史数据不补造。增加权限迁移、四语说明及后端/237用户浏览器回归。
- English: one paginated member table adds identity/IP/date filters, details and login history. Stores registration IP and successful login metadata/counts. Linux DO linking preserves existing 18+ approvals; new accounts still apply. Includes duplicate-link protection, migration and backend/browser tests with 237 members.
- 日本語：ユーザー一覧を単一のページ分割表に統合し、ID・IP・作成日検索、詳細とログイン履歴を追加。登録IPと成功ログイン情報・回数を記録。Linux DO連携は既存18+承認を保持し、新規は申請が必要。重複連携対策、移行と237ユーザーでの回帰を追加。
- Tiếng Việt: gộp thành một bảng người dùng phân trang, thêm lọc danh tính/IP/ngày tạo, chi tiết và lịch sử đăng nhập. Ghi IP đăng ký và thông tin đăng nhập thành công. Liên kết Linux DO giữ quyền 18+ cũ, tài khoản mới vẫn gửi đơn; thêm chống liên kết trùng, di chuyển và kiểm thử với 237 người dùng.

## 2026-12-02 · 用户私有素材（未发布）

- 中文：人物/服装上传统一要求登录，保存到账号并跨设备复用；JPG/PNG/WebP生成标准WebP缩略图与预览图，保留原图及现有资料结构。新增我的素材、工作台私有选择、管理员查询/下载/禁用与留存审计；图片走私有媒体卷鉴权，用户移除后台仍保留。新增迁移、备份范围及隔离/转换回归。
- English: signed-in portrait/outfit uploads persist across devices with standard WebP variants, retained originals and editable catalog fields. Adds My references, private studio selection, admin browsing/download/disable and retention audits. Private volume media requires authorization; removed items remain on the server. Includes migrations, backup coverage and isolation/conversion regressions.
- 日本語：人物・衣装アップロードをログイン必須にし、アカウントで再利用可能に。WebP縮小画像・原本・既存形式の資料を保存し、自分の素材とスタジオ選択、管理者の閲覧・ダウンロード・無効化・監査を追加。非公開ボリュームの画像は認証必須で、取り除いた素材も保持。移行・バックアップ・権限と変換の回帰を追加。
- Tiếng Việt: yêu cầu đăng nhập khi tải ảnh người/trang phục, lưu theo tài khoản để dùng lại trên nhiều thiết bị. Tạo WebP chuẩn, giữ bản gốc và trường dữ liệu hiện có; thêm tư liệu riêng, chọn trong Studio, quản trị xem/tải xuống/vô hiệu hóa và nhật ký lưu giữ. Ảnh trên volume riêng tư cần xác thực, tư liệu đã gỡ vẫn được giữ. Bổ sung di chuyển, sao lưu và kiểm thử cách ly/chuyển đổi.

## 2026-12-02 · 每日免费生图（未发布）

- 中文：后台配置 OpenAI 兼容 URL、加密 Key、模型、参考图协议与每日次数；所有已登录账号独立计额，北京时间零点重置。MySQL 事务预占、成功扣额、失败返还与重复请求防护；工作台和快速生成默认免费，可手动切换自有服务，保留原 API 配置。新增四语额度显示、权限迁移及 mock 生图／真实 MySQL 并发测试。
- English: adds admin-configured OpenAI-compatible free generation with encrypted credentials, model/protocol settings and per-account daily credits resetting at midnight Beijing time. MySQL reservations settle successful images, refund failures and reject duplicate requests. Studio and quick generation default to free service with explicit switching to personal credentials, multilingual quota displays, permission migration and mock/MySQL concurrency tests.
- 日本語：管理画面にOpenAI互換の無料生成設定と暗号化キー、モデル・プロトコル・毎日の利用枠を追加。アカウントごとに北京時間0時でリセットし、MySQLで予約・成功精算・失敗返却・重複防止を実施。スタジオとクイック生成は無料が既定で、自分の設定を保持したまま切替可能。四言語表示・権限移行・mockとMySQL並行テストを追加。
- Tiếng Việt: thêm cấu hình tạo ảnh miễn phí tương thích OpenAI với key mã hóa, mô hình, giao thức và hạn mức mỗi tài khoản, đặt lại lúc nửa đêm Bắc Kinh. MySQL giữ chỗ, trừ lượt thành công, hoàn lượt thất bại và chặn yêu cầu trùng. Studio/tạo nhanh mặc định miễn phí, cho phép chuyển rõ ràng sang dịch vụ riêng; bổ sung bốn ngôn ngữ, di chuyển quyền và kiểm thử mock/MySQL đồng thời.

## 2026-12-02 · 生成记录空态收紧（未发布）

- 中文：生成记录空态改为居中限宽的页面标题与紧凑卡片，使用小型线性图标、常规字号和按钮；移除空态顶栏覆盖及工作台误选中下划线。保留四语、深色、手机、工作台跳转、读取错误和记录操作。
- English: empty history uses a centered bounded page heading and compact card with a small outline icon and standard text/actions. Removed special header overrides and the false Studio active underline; preserved four languages, themes, mobile, navigation, storage errors and record actions.
- 日本語：生成履歴の空状態を幅制限の中央配置、見出しと小さな線画アイコン・通常サイズの文字とボタンを持つカードへ変更。専用ヘッダーとスタジオの誤選択下線を削除し、四言語・テーマ・スマホ・遷移・読込エラー・履歴操作を維持。
- Tiếng Việt: thu gọn lịch sử trống thành tiêu đề và thẻ căn giữa giới hạn chiều rộng, với biểu tượng nét nhỏ, chữ và nút cỡ thường. Bỏ kiểu đầu trang riêng và gạch chân chọn nhầm Studio; giữ bốn ngôn ngữ, giao diện, điện thoại, điều hướng, lỗi đọc và thao tác bản ghi.

## 2026-12-02 · 已登录个人中心收紧（未发布）

- 中文：会员个人中心改为居中且限宽的设置页，缩小侧栏、头像、字号和卡片；改密/退出采用普通按钮，API与偏好控件紧凑排列。Linux DO绑定信息收紧，成功与取消提示不再使用错误红；保留授权错误、改密退出、同步重试、导入、手机和四语。
- English: compacted signed-in settings into a centered bounded layout with smaller navigation, avatar, typography, cards and controls. Password/sign-out actions use ordinary buttons; Linux DO binding is compact and success/cancellation messages have distinct statuses. Preserved authorization errors, account actions, sync retries, imports, mobile and four languages.
- 日本語：ログイン後の設定を幅制限の中央配置に変更し、サイドバー・画像・文字・カード・操作を縮小。パスワード変更/ログアウトは通常ボタンにし、Linux DO連携情報と成功/取消/エラー表示を整理。認証エラー、同期再試行、読込、スマホと四言語を維持。
- Tiếng Việt: thu gọn trang đã đăng nhập, giới hạn chiều rộng và căn giữa; giảm thanh bên, ảnh, chữ, thẻ và điều khiển. Đổi mật khẩu/đăng xuất dùng nút thường; Linux DO gọn hơn và phân biệt thành công/hủy/lỗi. Giữ lỗi ủy quyền, thử lại đồng bộ, nhập dữ liệu, điện thoại và bốn ngôn ngữ.

## 2026-12-02 · Linux DO 授权登录（未发布）

- 中文：保留密码登录，新增 Linux DO 首次授权注册、登录和显式绑定；后台配置应用凭据，Secret 加密且不回显。一次性状态绑定浏览器与会话，配置 revision 变化使旧授权失效；升级幂等补充菜单与权限。无密码成员不显示改密入口，账号数据和18+审批保持独立。真实服务商授权须部署配置后验收。
- English: adds optional Linux DO registration, sign-in and explicit account linking alongside password authentication. Admin settings encrypt the client secret without returning it. Single-use state binds the browser/session; configuration revisions invalidate pending authorization. Includes menu/policy upgrades and passwordless account UI; live-provider acceptance requires deployed credentials.
- 日本語：既存のパスワード認証にLinux DO登録・ログイン・明示的なアカウント連携を追加。管理画面のSecretは暗号化し非表示。一回限りの状態をブラウザとセッションに結び付け、設定変更時は旧認証を無効化。メニュー・権限移行とパスワードなしのUIに対応。実サービス検証はデプロイ後に実施。
- Tiếng Việt: thêm đăng ký, đăng nhập và liên kết Linux DO bên cạnh mật khẩu. Bí mật ứng dụng được mã hóa, không trả lại qua API. Trạng thái dùng một lần gắn với trình duyệt/phiên; thay đổi cấu hình vô hiệu hóa quyền đang chờ. Bổ sung di chuyển menu/quyền và giao diện tài khoản không mật khẩu; cần cấu hình triển khai để kiểm chứng nhà cung cấp thực.

## 2026-12-01 · 姿势参考优先级（未发布）

- 中文：自动提示词明确以姿势参考作为动作与机位依据，匹配四肢和触地关系，不沿用人物或服装图动作；“减少误拦截”移除额外的自然放松动作要求。保留手改提示词。添加中英、开关两态及三图实际上传回归；模拟测试不代表模型能精确复现姿态。
- English: automatic prompts prioritize pose references for posture and camera angle, including limb placement and ground contact, instead of copying person/outfit poses. Neutral wording no longer requests a relaxed pose. Preserves custom prompts; tests both languages, toggle states and three-image uploads. Mock tests do not establish model pose fidelity.
- 日本語：自動プロンプトで参考ポーズの動作・机位・四肢・接地を優先し、人物・衣装画像の動作を流用しないよう指定。「誤判定を減らす」のリラックス動作指定を削除し、手入力を維持。中英・切替状態・三画像送信を検証し、モデルの姿態再現精度は未検証。
- Tiếng Việt: mô tả tự động ưu tiên ảnh tư thế cho động tác, góc máy, tay chân và tiếp đất; không sao chép tư thế từ ảnh người hay quần áo. Bỏ yêu cầu thư giãn trong chế độ giảm chặn nhầm, giữ mô tả tự sửa. Kiểm tra hai ngôn ngữ, hai trạng thái và gửi ba ảnh; chưa xác nhận độ chính xác tư thế của mô hình thực.

## 2026-12-01 · 深度参考图同源读取（未发布）

- 中文：生图准备素材时，将已配置图片CDN上的图库图片通过本站已有媒体路径读取，避免深度图被CDN跨域限制拦截；无需修改R2。保留素材索引和18+鉴权、外站热链，素材网络错误独立显示，不再误报服务商连接失败。添加同源上传、机位、外站地址、错误与取消回归测试。
- English: generation reads configured CDN references through existing same-origin media routes, avoiding depth-map CORS failures without R2 changes. Preserves indexed media authorization, 18+ checks and external hotlinks; reports reference network errors separately. Adds upload, angle, external-URL, failure and cancellation regressions.
- 日本語：生成時に自サイトCDNの参考素材を既存の同一オリジン経路で取得し、R2を変更せず深度画像のCORS失敗を解消。画像索引、18+認証、外部直リンクを維持し、素材取得エラーを個別表示。アップロード・角度・外部URL・失敗・中止の回帰テストを追加。
- Tiếng Việt: tạo ảnh đọc tư liệu CDN đã cấu hình qua đường dẫn cùng nguồn hiện có, tránh lỗi CORS của bản đồ độ sâu mà không sửa R2. Giữ kiểm tra chỉ mục, quyền 18+ và URL ngoài; báo riêng lỗi tải tư liệu. Thêm kiểm tra tải lên, góc nhìn, URL ngoài, lỗi và hủy.

## 2026-12-01 · 三库工具栏统一（未发布）

- 中文：姿势、人像、服装库统一复用深度姿势库的标题、间距、紧凑工具栏与首行筛选；批量、排序、速写、随机常显，专用条件收进更多筛选。姿势数量统一显示组数和图片数，人像与服装补齐四语副标题；保留图片布局与选材流程。
- English: unified pose, portrait and costume headings, spacing, compact toolbars and first filter rows with depth poses. Bulk selection, sorting, sketch and random stay visible; specialized facets open under More filters. Pose counts show groups/images, descriptions support four languages, and image layouts and reference selection remain available.
- 日本語：ポーズ・人物・衣装集の見出し、余白、操作列、先頭条件を深度ポーズ集に統一。一括選択・並べ替え・クロッキー・ランダムを常設し、詳細条件は追加フィルター内へ配置。組数/画像数と四言語の説明を整え、画像配置と参考選択を維持。
- Tiếng Việt: thống nhất tiêu đề, khoảng cách, thanh công cụ gọn và hàng lọc đầu của ba thư viện với tư thế chiều sâu. Luôn hiện chọn hàng loạt, sắp xếp, ký họa và ngẫu nhiên; bộ lọc riêng mở theo yêu cầu. Đồng bộ số nhóm/ảnh, mô tả bốn ngôn ngữ và giữ bố cục ảnh cùng chọn tư liệu.

## 2026-12-01 · 素材库直接切换（未发布）

- 中文：移除素材库分类下拉与当前库名称旁的菜单箭头；顶栏直接返回本次会话上次浏览的图库，十二库通过常驻链接切换，保留真实数量、四语、手机横向滚动、键盘、新标签页和浏览器历史。
- English: removed the category dropdown and current-library menu arrow. The header returns directly to the last library visited during the session; twelve direct links retain real counts, localization, mobile scrolling, keyboard access, new tabs and browser history.
- 日本語：分類メニューと現在の素材集名の矢印を削除。ヘッダーから同一セッションで最後に閲覧した素材集へ直接戻り、十二の常設リンクで切替。実件数・四言語・スマホ横スクロール・キー操作・別タブ・履歴を維持。
- Tiếng Việt: bỏ menu phân nhóm và mũi tên cạnh tên thư viện. Đầu trang trở lại thư viện vừa xem trong phiên; mười hai liên kết giữ số lượng thật, bản dịch, cuộn điện thoại, bàn phím, tab mới và lịch sử trình duyệt.

## 2026-12-01 · 18+入口收纳（未发布）

- 中文：移除顶栏18+入口，将原开关收进「我的 → 内容访问」折叠项；手机端位于「系统设置」内。采用中性文字和小开关，保留登录、成年确认、管理员审批及主动开启流程。
- English: moved the 18+ switch from the header into a collapsed Content access section in My account, inside System settings on mobile. Used neutral text and a compact switch; retained sign-in, age confirmation, administrator approval and explicit activation.
- 日本語：ヘッダーの18+入口を廃止し、マイページの折りたたみ式アクセス設定へ移動。スマホではシステム設定内に配置。控えめな文字と小さなスイッチに変更し、ログイン・年齢確認・管理者承認・本人による有効化を維持。
- Tiếng Việt: chuyển nút 18+ từ thanh đầu trang vào mục quyền truy cập thu gọn ở trang cá nhân, trong cài đặt hệ thống trên điện thoại. Dùng chữ trung tính và công tắc nhỏ; giữ đăng nhập, xác nhận tuổi, phê duyệt và chủ động bật.

## 2026-12-01 · 工作台生成结果布局（未发布）

- 中文：收紧结果页宽度、标题与操作；“继续编辑”常显，设为原图/对比拆分，提示词入口不再悬停才出现。结果、原图和参考素材分别标注，默认完整预览；对比从中间开始并贴合实际图片，去除自动摆动。保留真实下载/打包、生成重试、草稿、权限和手机预览。
- English: compacted the result workspace with visible editing and prompt actions, separate original/comparison controls and labeled result/source/reference groups. Images open complete; optional comparison starts centered and fits the actual image, without automatic motion. Preserved downloads, ZIP, retries, drafts, access checks and mobile preview.
- 日本語：結果画面を縮小・中央配置し、編集とプロンプト入口を明示。元画像設定と比較を分離し、結果・元画像・参考素材を区分。全体表示を初期状態にし、比較は画像内の中央から開始、自動移動を廃止。保存・再試行・下書き・権限・スマホ表示を維持。
- Tiếng Việt: thu gọn màn hình kết quả, hiện rõ sửa tiếp và mô tả; tách đặt ảnh gốc/so sánh và các nhóm ảnh. Mặc định xem đầy đủ, so sánh từ giữa trong khung ảnh, bỏ chuyển động tự động. Giữ tải/ZIP, thử lại, bản nháp, quyền truy cập và xem trên điện thoại.

## 2026-12-01 · 收藏页布局与空态（未发布）

- 中文：收藏页改为限制宽度的居中布局，缩小标题/操作/卡片文字。占位分类改为真实素材类型和计数；空收藏隐藏分类，仅提供浏览素材库、导入收藏，禁用无内容的导出/清空。保留搜索、菜单、备份格式、撤销、账号和18+边界，验证真实分类与空态导入流程。
- English: compacted favorites into a centered bounded layout with real reference categories/counts. Empty favorites offers browse/import actions and disables export/clear. Preserved search, menus, backup format, undo and account/adult boundaries; verified filtering and empty import flows.
- 日本語：お気に入りを幅制限の中央配置に変更し、操作・文字を縮小。実素材分類/件数で絞り込み、空状態は素材集/読込の二入口を表示。検索・メニュー・形式・取消・アカウント/18+境界を維持し操作を検証。
- Tiếng Việt: thu gọn trang yêu thích, căn giữa và lọc theo tư liệu thật. Khi trống hiện duyệt/nhập và khóa xuất/xóa. Giữ tìm kiếm, menu, sao lưu, hoàn tác, quyền tài khoản/18+; kiểm tra lọc và nhập từ trạng thái trống.

## 2026-12-01 · 工作台画板与连续添加（未发布）

- 中文：参考卡片改为紧凑等高并显示真实名称/类别，少量参考居中；顶部常显添加按钮、卡片旁新增四类直达入口、底部参考控件显示文字与数量。新增复用原选择器，完成后恢复焦点并保留手写提示词；清理旧单行编辑样式覆盖，修复窄屏画板被挤压和中等屏示例滚动，保留导出/草稿/生成/权限。
- English: made reference cards compact with real names/categories and centered small selections. Added visible header/adjacent additions and a labeled composer control. Reused actual pickers with restored focus and preserved prompts; removed obsolete single-line overrides and fixed narrow-screen overlap/sample scrolling while retaining export, drafts, generation and access checks.
- 日本語：参考カードを実名・分類付きのコンパクトな等高配置に変更し、少数は中央表示。上部・画像横・入力部に追加入口を明示。既存選択UI・フォーカス復帰・手入力を維持し、古い一行入力の上書きと狭幅の重なりを修正。書出し・下書き・生成・権限を維持。
- Tiếng Việt: thu gọn thẻ, hiện tên/danh mục thật và căn giữa khi ít tư liệu. Thêm lối chọn rõ ở đầu, cạnh ảnh và thanh nhập; dùng bộ chọn thật, giữ prompt và khôi phục tập trung. Bỏ kiểu nhập một dòng cũ, sửa chồng lấp màn hình hẹp, giữ xuất ảnh, bản nháp, tạo ảnh và quyền truy cập.

## 2026-12-01 · 页脚入口简化（未发布）

- 中文：移除页脚“上游项目 PoseWear”链接及其闲置翻译，保留隐私说明入口。
- English: removed the upstream-project footer link and unused translations; kept the privacy entry.
- 日本語：フッターの上流プロジェクトリンクと未使用の翻訳を削除し、プライバシー案内を維持。
- Tiếng Việt: bỏ liên kết dự án gốc và bản dịch không dùng ở chân trang, giữ mục quyền riêng tư.

## 2026-12-01 · 个人中心布局收紧（未发布）

- 中文：游客桌面个人中心由通栏对称大卡片改为居中且限制宽度的两栏，左侧登录/注册，右侧纵排API、内容偏好与个人内容；收紧标题、插画、开关和间距，常显字段标签，用户名改用人物图标，修正命令搜索对齐。保留手机、会员布局和实际功能，补充宽度、四语及注册错误布局验证。
- English: replaced oversized guest account cards with a centered bounded desktop layout: authentication left, API/preferences/personal links stacked right. Reduced typography/artwork/switch sizes, restored visible field labels, corrected the username icon and command-search alignment. Preserved mobile/member layouts and functionality, with responsive/localized/error coverage.
- 日本語：ゲストの個人ページを全幅の大きなカードから中央配置・幅制限の二列に変更。左に認証、右にAPI・設定・個人リンクを配置。見出し・画像・スイッチを縮小し、入力ラベル・人物アイコン・検索位置を修正。スマホ・会員画面と機能を維持し、四言語・画面幅・登録エラーを検証。
- Tiếng Việt: thay thẻ tài khoản khách quá rộng bằng bố cục hai cột gọn ở giữa: xác thực bên trái, API/tùy chọn/liên kết cá nhân bên phải. Thu nhỏ chữ, hình, công tắc; hiện nhãn nhập, sửa biểu tượng tên người dùng và căn tìm kiếm. Giữ giao diện điện thoại/thành viên cùng chức năng, kiểm tra kích thước/ngôn ngữ/lỗi đăng ký.

## 2026-12-01 · 深度姿势18+漏标修复（未发布）

- 中文：修复135个敏感深度姿势缺少18+标记而公开的问题，线稿/深度统一敏感系列与分类判定；两库各98条普通、190条受限。原始生成、Go发布/旧指纹/媒体索引及前台/预览/MCP均覆盖历史漏标，受限输出补标，关闭后清理引用。冻结数据保留原始校验和；部署需重新发布目录及媒体索引。
- English: fixed 135 sensitive depth poses missing adult flags. Line-art and depth use the same classification, with 98 public and 190 restricted references each. Covered raw generation, Go publishing/legacy fingerprints/media indexes and browser/preview/MCP; preserved frozen checksums. Deployment requires republishing catalogs and media permissions.
- 日本語：135件の深度ポーズの制限フラグ欠落を修正。線画と深度の判定を共通化し、各98件を公開、190件を制限。素材生成、Go公開処理・旧指紋・画像索引、前台・プレビュー・MCPで旧データにも適用。凍結データのチェックサムを維持し、素材集・画像権限索引の再公開が必要。
- Tiếng Việt: sửa 135 tư thế chiều sâu thiếu cờ 18+. Thống nhất phân loại với tư thế nét, mỗi thư viện có 98 mục công khai và 190 mục giới hạn. Bao phủ tạo dữ liệu, xuất bản Go, tài nguyên cũ, chỉ mục ảnh, giao diện, xem trước và MCP; giữ nguyên checksum dữ liệu đóng băng. Cần xuất bản lại danh mục và quyền ảnh.

## 2026-12-01 · 姿势卡片文字统一（未发布）

- 中文：移除姿势库宽屏下隐藏名称、描述和文字容器的样式，和深度姿势库一样常显真实文字；保留手机名称/分类。新增八档尺寸、两库、四语及长名称不重叠回归。
- English: restored visible pose-card names and descriptions on desktop, matching depth-pose cards while retaining mobile names/categories. Added coverage for both libraries, eight widths, four locales and long-name layout.
- 日本語：デスクトップのポーズ名・説明を非表示にする指定を削除し、深度ポーズと同様に常時表示。スマホの名称・分類を維持し、二素材集・八画面幅・四言語・長文の配置を検証。
- Tiếng Việt: bỏ kiểu ẩn tên/mô tả tư thế trên máy tính để luôn hiện như tư thế chiều sâu, giữ tên/danh mục trên điện thoại. Thêm kiểm tra hai thư viện, tám độ rộng, bốn ngôn ngữ và tên dài.

## 2026-12-01 · 图库直达导航与筛选弹层（未发布）

- 中文：十二库使用可点击的直达链接，当前项高亮，手机横向切库；移除分组与页面混合的假页签。统一各库当前页菜单入口，人像五项筛选、两项排序及其他图库排序改用站内主题下拉框；保留实际筛选值、键盘、取消、焦点、重绘同步和四语。更新资源指纹、离线缓存与交互回归。
- English: added twelve direct library links with current-route highlighting and mobile scrolling. Unified current-library controls and themed portrait filters/library sorting, preserving real values, keyboard, cancellation, focus, redraw synchronization and four locales. Updated fingerprinted resources, offline cache and interaction coverage.
- 日本語：十二素材集の直接リンク・現在位置・スマホ横スクロールを追加。現在ページの入口を共通化し、人像の絞り込みと素材集の並べ替えをテーマ対応の選択UIに変更。実値・キー操作・取消・フォーカス・再描画同期・四言語を維持し、ビルド・キャッシュ・操作検証を更新。
- Tiếng Việt: thêm mười hai liên kết thư viện, đánh dấu trang hiện tại và cuộn ngang trên điện thoại. Đồng nhất lối vào trang, hộp lọc chân dung và sắp xếp theo giao diện; giữ dữ liệu thật, bàn phím, hủy, tập trung, đồng bộ khi vẽ lại và bốn ngôn ngữ. Cập nhật tài nguyên, bộ nhớ đệm và kiểm thử.

## 2026-12-01 · 工作台长提示词布局（未发布）

- 中文：提示词与参考/参数分层，空台及画板使用全宽多行输入，支持换行、自适应高度、字符计数及展开编辑。弹窗复用原输入和草稿，关闭恢复焦点，离页清理；中等宽度和手机分行，新增长文本实际生成/历史无截断、四语与布局回归。
- English: separated prompts from reference/parameter controls with full-width wrapping, automatic height, character counts and expanded editing. Reused the original field/draft, preserved focus and route cleanup, and verified responsive layouts plus full prompt generation/history.
- 日本語：入力と参考/設定を分離し、全幅・折り返し・自動高さ・文字数・拡大編集を実装。同じ入力と下書きを再利用し、フォーカス復帰・離頁清理・各画面幅と全文生成/履歴を検証。
- Tiếng Việt: tách mô tả khỏi tư liệu/tham số, thêm toàn chiều rộng, xuống dòng, tự tăng chiều cao, đếm ký tự và sửa mở rộng. Dùng cùng ô/bản nháp, khôi phục tập trung, đóng khi chuyển trang và kiểm tra tạo ảnh/lịch sử không cắt văn bản.

## 2026-12-01 · 移除未接入的第三方登录（未发布）

- 中文：删除Google、Apple入口及“其他方式登录”分隔区，清理相关样式与翻译并收紧游客卡片留白；保留用户名密码登录、注册、密码显隐和真实错误提示。
- English: removed unsupported Google/Apple sign-in buttons, divider, styles and translations; tightened guest-card spacing while retaining username/password authentication and errors.
- 日本語：未対応のGoogle・Apple入口と区切り、関連スタイル・翻訳を削除。カード余白を調整し、ユーザー名認証とエラー表示を維持。
- Tiếng Việt: bỏ nút Google/Apple chưa hỗ trợ, phần phân cách, kiểu dáng và bản dịch; thu gọn thẻ khách, giữ xác thực tên người dùng và thông báo lỗi.

## 2026-12-01 · 个人区域导航动线（未发布）

- 中文：移除“我的”主导航下拉菜单，点击直接进入个人中心；收藏、最近浏览、生成记录改为个人区域内持续可见的二级导航，保留真实计数、四语、手机横向滚动、深链、键盘、新标签页及前进后退。参考Firefly文件页与Primer关联视图导航，清理旧菜单样式和测试入口。
- English: replaced the “My” dropdown with a direct personal-center link and persistent local navigation for favorites, recent views and generation history. Preserved real counts, localization, mobile scrolling, native links, keyboard and browser history; followed Firefly Files and Primer navigation principles.
- 日本語：「マイページ」のメニューを直接リンクと個人エリアの共通ナビに変更。お気に入り・最近の閲覧・生成履歴、実件数・四言語・スマホ・リンク操作・ブラウザー履歴を維持。
- Tiếng Việt: thay menu “Của tôi” bằng liên kết trực tiếp và điều hướng nội bộ cho mục yêu thích, gần đây, lịch sử tạo ảnh. Giữ số liệu thật, bản dịch, cuộn điện thoại, bàn phím, liên kết và lịch sử trình duyệt.

## 2026-12-01 · 18+登录与管理员审批（未发布）

- 中文：18+需登录、成年申请、管理员批准后主动开启；新增审核记录、拒绝/撤销及服务端偏好、目录、媒体鉴权。公开目录/MCP排除受限条目，防止本机设置和历史素材绕过，关闭时清理引用并中止生成。
- English: require sign-in, adult declaration, administrator approval and explicit activation. Added review records, rejection/revocation and server authorization. Public catalogs/MCP exclude restricted records; local flags and history cannot bypass access.
- 日本語：ログイン・年齢確認申請・管理者承認後の明示的な有効化を必須化。審査記録・拒否・取消・サーバー認可を追加。公開素材集/MCPから対象素材を除外し、端末設定や履歴の迂回を防止。
- Tiếng Việt: yêu cầu đăng nhập, xác nhận tuổi, quản trị viên duyệt và chủ động bật. Thêm xét duyệt, từ chối/thu hồi và kiểm tra quyền. Danh mục công khai/MCP loại tư liệu giới hạn; cờ cục bộ và lịch sử không thể vượt quyền.

## 2026-12-01 · 工作台参数浮层统一（未发布）

- 中文：将比例/数量从系统原生下拉框改为应用内浮层，与风格面板统一边框、圆角、阴影和选中态。保留草稿与生成参数，补齐键盘、取消、定位、父子面板与命令的焦点处理，适配四语/主题/窄屏；修复界面/描述语言混用导致的重绘循环及横屏预览遮挡参数入口，增加实际选择流程和构建资源检查。
- English: replaced native ratio/count dropdowns with application popovers matching the style panel. Preserved draft/generation values and added keyboard, cancellation, placement and parent/command focus handling. Fixed UI/description language redraw loops and short landscape overlap, with localized responsive/theme and build coverage.
- 日本語：比率/枚数をOSの選択UIからスタイル面板と共通の外観に変更。下書き/生成値を維持し、キー操作・取消・配置・親面板/コマンドのフォーカスに対応。界面/説明言語の再描画ループと横画面の重なりを修正し、四言語・テーマ・狭幅とビルド検証を追加。
- Tiếng Việt: thay hộp chọn tỷ lệ/số lượng của hệ thống bằng hộp ứng dụng đồng nhất với phong cách; giữ giá trị bản nháp/tạo ảnh, thêm bàn phím, hủy, định vị và tập trung giữa hộp cha/lệnh. Sửa vòng lặp ngôn ngữ và chồng lấp màn hình ngang, bổ sung kiểm tra ngôn ngữ/giao diện/màn hình/tài nguyên.

## 2026-11-30 · 图库导航简化与标题统一（未发布）

- 中文：移除图库正文四组分类导航及人像重复页签，十二库统一使用顶栏素材库菜单；保留各库独立筛选、排序和详情。统一姿势/深度等九页标题与四语说明，清理旧导航逻辑、样式和分类图预缓存。新增十二库切换、刷新/前进后退、键盘与六档尺寸回归。
- English: removed body category navigation and duplicate portrait tabs; all twelve libraries use the header menu while retaining their own filters, sorting and details. Unified headings and translated descriptions across nine pages, removed obsolete navigation code/styles and image precaching, and added routing/history/keyboard/responsive regressions.
- 日本語：本文の分類ナビと人像の重複タブを削除し、十二素材集をヘッダーメニューに統一。各素材集の絞り込み・並び順・詳細を維持。九ページの見出しと四言語説明、不要な処理・スタイル・画像キャッシュの整理、経路/履歴/キーボード/六画面幅の検証を追加。
- Tiếng Việt: bỏ điều hướng phân loại trong nội dung và tab chân dung trùng lặp; dùng menu đầu trang cho mười hai thư viện, giữ bộ lọc, sắp xếp và chi tiết. Thống nhất tiêu đề/mô tả chín trang, dọn mã/style/cache ảnh cũ và thêm kiểm tra tuyến, lịch sử, bàn phím và sáu độ rộng.

## 2026-11-30 · 全站动线与布局统筹（未发布）

- 中文：统一全站三项导航、78px桌面顶栏及设置入口，手机标识当前库；修复跨库排序串用、工作台返回丢失排序、非图库搜索入口、手机翻面入口与未翻译排序文案。补齐弹窗键盘互斥、灯箱深链切换和离页清理；手机结果选择与下载同步，离页/桌面缩放关闭全屏，菜单支持外部关闭与Escape。同步问题清单、四语文档及浏览器回归。
- English: unified navigation, desktop headers and preferences; fixed library sort leakage, return sorting, workspace search, mobile pose/depth switching and missing translations. Added modal keyboard ownership, lightbox route cleanup and synchronized phone previews/downloads, with fullscreen/menu cleanup, audit notes and regression coverage.
- 日本語：ナビ・デスクトップヘッダー・設定を統一し、素材集の並び順漏れ、復帰時の順序、作業画面検索、スマホの線画/深度切替と翻訳を修正。ダイアログのキー操作・深いリンク・画面退出処理、スマホ表示とダウンロードの同期、全画面とメニューの終了を検証対象に追加。
- Tiếng Việt: thống nhất điều hướng, đầu trang và tùy chọn; sửa sắp xếp xuyên thư viện, khôi phục thứ tự, tìm kiếm trang làm việc, đổi nét/độ sâu và bản dịch trên điện thoại. Bổ sung quyền bàn phím hộp thoại, dọn trạng thái khi đổi liên kết/trang, đồng bộ xem trước/tải xuống và đóng toàn màn hình/menu, cùng ghi chép và kiểm thử.

## 2026-11-30 · 手机图库、工作台与个人中心设计稿还原（未发布）

- 中文：按22–24稿实现紧凑顶栏、双列图库、真实筛选/卡片菜单/常驻选材栏，工作台手机预览、真实缩略图切换、大图与下载，以及个人中心登录摘要、实际内容计数和展开设置。保留四语、主题、18+、草稿、生成与账号隔离；会员与通知明确未开放，禁用入口。补齐六档尺寸、触屏、错误恢复、桌面归位、Go指纹与预缓存验证。
- English: implemented mobile mockups 22–24 with compact shared navigation, a two-column library and persistent reference bar, studio phone previews with real thumbnails/fullscreen/downloads, and account cards with real counts and expandable settings. Preserved languages, themes, age controls, drafts, generation and account isolation; membership/notifications remain explicitly unavailable. Added responsive, touch, error recovery, desktop restoration and Go asset/cache checks.
- 日本語：22–24稿に沿い、共通ヘッダー、二列素材集・常設参考バー、実画像のスマホプレビュー・全画面・ダウンロード、ログイン・実件数・展開式設定を実装。四言語・テーマ・18+・下書き・生成・アカウント分離を維持。メンバーと通知は準備中と明示し、六画面幅・タッチ・復旧・デスクトップ復帰・Go資産/キャッシュを検証。
- Tiếng Việt: triển khai bản di động 22–24 với điều hướng chung, thư viện hai cột/thanh tư liệu cố định, xem trước điện thoại với ảnh thật/toàn màn hình/tải xuống và thẻ tài khoản/số liệu thật/cài đặt mở rộng. Giữ ngôn ngữ, giao diện, 18+, bản nháp, tạo ảnh và tách tài khoản; ghi rõ thành viên/thông báo chưa mở. Bổ sung kiểm tra kích thước, cảm ứng, phục hồi lỗi, trở lại máy tính và tài nguyên/cache Go.

## 2026-11-30 · 灯箱至年龄与隐私弹窗设计稿还原（未发布）

- 中文：按16–21稿实现灯箱、API设置、命令面板、速写、搜索空态及年龄/隐私弹窗。保留真实角度、草稿、配置协议和账号隔离；新增折叠工具、模型选择、2分钟默认练习、真实搜索建议和可展开隐私政策，补齐加载失败、取消回调与练习返回状态。同步四语、主题、九档视口、Go指纹与预缓存检查。
- English: implemented mockups 16–21 for the lightbox, API settings, commands, sketch practice, empty search and age/privacy dialogs. Retained real views, drafts, provider protocols and account isolation; added collapsed tools, model choices, two-minute initial practice, real search suggestions and expandable privacy details, with explicit errors and restored cancellation/return state. Added language, theme, nine-viewport and Go asset/cache checks.
- 日本語：16–21稿のライトボックス・API設定・コマンド・練習・検索空状態・年齢/プライバシーを実装。実視角・下書き・接続方式・アカウント分離を維持し、折りたたみツール、モデル選択、初回2分練習、実素材の検索候補と詳細ポリシーを追加。失敗・取消・復帰状態、四言語・テーマ・九画面幅とGo指紋/キャッシュを検証。
- Tiếng Việt: triển khai bản 16–21 cho xem ảnh lớn, API, bảng lệnh, luyện phác họa, tìm kiếm rỗng và tuổi/quyền riêng tư. Giữ góc ảnh, bản nháp, giao thức và tách tài khoản; thêm công cụ thu gọn, chọn mô hình, mặc định hai phút, gợi ý thật và chính sách mở rộng. Kiểm tra lỗi, hủy, khôi phục, ngôn ngữ, giao diện, chín kích thước và tài nguyên/bộ nhớ đệm Go.

## 2026-11-30 · 参考篮与素材选择器设计稿还原（未发布）

- 中文：按14、15设计图实现底部通栏参考篮与六列素材选择弹窗，补齐加图位、折叠工具、类型筛选、已选缩略图移除和上下完成入口；保留真实目录、视角、数量限制及草稿，新增四语、主题、九档视口回归，样式纳入Go指纹和预缓存。
- English: matched mockups 14/15 with a full-width bottom basket and six-column picker, add actions, collapsed tools, outfit filters, removable selections and two Done actions; retained real catalogs, angles, limits and drafts, with language/theme/responsive tests and fingerprinted precaching.
- 日本語：14・15稿に合わせ、全幅の下部参考バスケットと六列素材選択、追加・折りたたみ・服装フィルター・選択削除・上下完了を実装。実素材・視角・枚数制限・下書きを維持し、四言語・テーマ・九画面幅と指紋化/事前キャッシュを追加。
- Tiếng Việt: khớp bản 14/15 với giỏ tham chiếu toàn chiều rộng phía dưới và bộ chọn sáu cột, thêm ảnh, công cụ thu gọn, lọc trang phục, xóa ảnh đã chọn và hai nút hoàn tất; giữ dữ liệu, góc ảnh, giới hạn và bản nháp, kiểm tra đa ngôn ngữ/giao diện/kích thước cùng dấu vân tay và bộ nhớ đệm.

## 2026-11-30 · 已登录个人中心设计稿还原（未发布）

- 中文：按 13 设计图实现侧栏、账号横幅、API 状态、主题语言偏好和个人链接；接入真实资料与同步状态，保留改密、退出、游客导入和错误处理，修复同步重试成功后的残留错误。API 配置状态不冒充连接验证。新增四语与响应式回归，样式纳入 Go 指纹和预缓存。
- English: implemented member-account mockup 13 with the sidebar, account banner, API status, shared theme/language preferences and personal links; retained real account data, sync states, password changes, sign-out and imports, and cleared stale errors after successful sync retries. Configuration status does not claim verified connectivity. Added localized responsive coverage and registered CSS for fingerprinting and precaching.
- 日本語：ログイン後の13稿に合わせてサイドバー・アカウント・API状況・テーマと言語・関連リンクを実装。実データ・同期状態・改密・ログアウト・移行を維持し、同期再試行後の残留エラーを修正。設定状況と接続検証を区別し、四言語・レスポンシブ検証とCSS指紋・キャッシュ登録を追加。
- Tiếng Việt: triển khai trang đăng nhập theo bản 13 với thanh bên, tài khoản, API, giao diện/ngôn ngữ dùng chung và liên kết cá nhân; giữ dữ liệu thật, đồng bộ, đổi mật khẩu, đăng xuất và nhập dữ liệu, sửa lỗi còn sót sau thử lại đồng bộ thành công. Phân biệt cấu hình với xác minh kết nối; thêm kiểm tra đa ngôn ngữ, kích thước và đăng ký CSS vào dấu vân tay/bộ nhớ đệm.

## 2026-11-30 · 游客个人中心设计稿还原（未发布）

- 中文：按 12 设计图还原顶栏、双列四卡片、登录表单、API 空态与个人内容入口；新增密码显隐、共享 18+ 顶栏入口及四语适配。保留用户名密码认证，未接入的 Google／Apple 登录明确禁用，服务错误保留重试；新增样式纳入 Go 指纹与预缓存。
- English: matched guest-account mockup 12 with the header, four panels, login form, API empty state and personal links; added password visibility, a shared 18+ header switch and four languages. Kept username/password authentication, explicitly disabled unsupported social sign-in and retained visible service errors and retries; registered the stylesheet for fingerprinting and precaching.
- 日本語：ゲストの12稿に合わせたヘッダー・四区画・ログイン・API空状態・個人リンクを実装。パスワード表示・18+状態共有・四言語に対応。ユーザー名認証を維持し、未対応の外部ログインを明示して無効化、エラーと再試行を保持。CSSを指紋表とキャッシュに登録。
- Tiếng Việt: khớp trang khách với bản 12 gồm đầu trang, bốn khu vực, đăng nhập, API trống và liên kết cá nhân; thêm hiện mật khẩu, nút 18+ dùng chung trạng thái và bốn ngôn ngữ. Giữ xác thực tên người dùng, vô hiệu hóa rõ đăng nhập ngoài chưa hỗ trợ, giữ lỗi và thử lại; đăng ký CSS vào dấu vân tay và bộ nhớ đệm.

## 2026-11-30 · 生成记录空态设计稿还原（未发布）

- 中文：按 11 设计图还原空记录顶栏、浅灰画布、原稿插画、居中文案和红色工作台入口；补充四语、主题、八档布局、状态切换及存储错误重试验证，图片纳入 Go 指纹和预缓存。
- English: matched empty-history mockup 11 with its header, pale canvas, original artwork, centered copy and red studio action; added language, theme, responsive, transition and storage-error retry checks, with the image fingerprinted and precached.
- 日本語：履歴なしの11稿に合わせ、ヘッダー・淡い背景・原稿イラスト・中央の案内・スタジオボタンを実装。四言語・テーマ・八画面幅・状態遷移・読込再試行を検証し、画像をGo指紋表と事前キャッシュに登録。
- Tiếng Việt: khớp trạng thái lịch sử trống với thiết kế 11, giữ hình gốc, nền nhạt, lời nhắc giữa trang và nút Studio đỏ; thêm kiểm tra ngôn ngữ, giao diện, tám độ rộng, chuyển trạng thái và thử lại lỗi lưu trữ, đăng ký ảnh vào Go và bộ nhớ đệm.

## 2026-11-30 · 生成记录设计稿还原（未发布）

- 中文：按 10 设计图还原顶栏、统计、胶囊工具栏、五列横图和卡片操作；保留真实本机数据、200 条保存规则、账号隔离、筛选、导出和撤销，补充四语、深色、八档宽度与 Go 构建校验。
- English: matched history mockup 10 with header statistics, pill controls, five landscape columns and card actions; retained real local data, the 200-record limit, account isolation, filtering, exports and undo, with language, theme, responsive and build checks.
- 日本語：生成履歴を10番のデザインに合わせ、統計・操作バー・五列カードを実装。実際の端末内データ、200件上限、アカウント分離・絞り込み・書き出し・取消を維持し、四言語・テーマ・画面幅・ビルドを検証。
- Tiếng Việt: khớp lịch sử với thiết kế 10, gồm thống kê, thanh thao tác và năm cột thẻ; giữ dữ liệu thật, giới hạn 200 bản ghi, tách tài khoản, lọc, xuất và hoàn tác, bổ sung kiểm tra ngôn ngữ, giao diện, bố cục và bản dựng.

## 2026-11-30 · 工作台空白态设计稿还原（未发布）

- 中文：按 07 设计图还原工作台空白态的顶栏、浅灰画布、原稿插图、并排参考入口及底部单行创作栏；详细设置收进风格菜单，参考画板与结果状态继续复用原控件。补充八档宽度、四语、状态切换与构建资源校验。
- English: matched the empty-studio mockup with the original illustration, pale canvas, paired actions and a single desktop composer; retained shared controls across studio states and added responsive, language, transition and build checks.
- 日本語：空のスタジオをデザイン稿に合わせ、原稿イラスト・淡いキャンバス・参考ボタン・一行の入力バーを実装。状態間で設定を共有し、画面幅・四言語・遷移・ビルドを検証。
- Tiếng Việt: khớp Studio trống với bản thiết kế, giữ hình minh họa gốc, khung nền nhạt và thanh soạn một dòng; dùng chung điều khiển giữa các trạng thái, bổ sung kiểm tra bố cục, ngôn ngữ, chuyển trạng thái và bản dựng.

## 2026-11-30 · 工作台参考画板设计稿还原（未发布）

- 中文：按 08 设计图实现四列主参考/补充参考卡片、顶部视图与导出操作、底部悬浮输入栏和按需设置；卡片支持换选、移除及键盘操作，保留真实选材、PNG 导出、草稿和生图。补充四语、深色主题、八档布局与模拟生图回归，资源纳入 Go 指纹和预缓存。
- English: matched mockup 08 with a four-column reference board, view/export controls, floating composer and on-demand settings; retained real selections, PNG export, drafts and generation, with accessible card actions, four languages, dark theme and eight-width checks.
- 日本語：08稿に合わせた四列参考ボード、表示/書き出し操作、入力バーと設定を実装。実素材・PNG・下書き・生成を維持し、カード操作・四言語・深色テーマ・八画面幅を検証。
- Tiếng Việt: khớp bản 08 với bảng tham chiếu bốn cột, nút xem/xuất, thanh nhập nổi và cài đặt; giữ tư liệu thật, PNG, bản nháp và tạo ảnh, kiểm tra thao tác thẻ, bốn ngôn ngữ, giao diện tối và tám độ rộng.

## 2026-11-30 · 最近浏览设计稿还原（未发布）

- 中文：按 06 设计图还原最近页顶栏、四列横图、浏览时间底栏和更多菜单，清空操作移至标题右侧；保留真实记录、搜索、详情、收藏、入篮、移除与撤销，修正继承图库排序的问题，补充四语、八档布局与存储同步回归。
- English: matched recent views to mockup 06 with four landscape columns, timestamps, card menus and heading actions; retained browsing data and gallery actions, fixed inherited sorting and added four-language, eight-width and storage-sync checks.
- 日本語：閲覧履歴を 06 デザインに合わせ、四列の横画像・閲覧時刻・メニュー・全削除を実装。実データと既存操作を維持し、他の素材集から引き継いだ並び順を修正、四言語・八画面幅・保存同期を検証。
- Tiếng Việt: khớp trang đã xem với bản 06, gồm bốn cột ảnh ngang, thời gian, menu và thao tác đầu trang; giữ dữ liệu và thao tác thật, sửa thứ tự kế thừa, bổ sung kiểm tra bốn ngôn ngữ, tám độ rộng và đồng bộ lưu trữ.

## 2026-11-30 · 工作台结果设计稿还原（未发布）

- 中文：按 09 设计图还原全宽结果面板、顶部操作、居中对比图与底部缩略图；支持单图打包、原图/参考查看、返回编辑和当原图。同步四语、主题、手机布局、Go 指纹资源与预缓存，补充八档布局和 mock 生成/失败/重试回归。
- English: matched the studio-result mockup with a full-width panel, top actions, centered comparison and reference filmstrip; retained generation and explicit errors, with four languages, responsive themes, fingerprinting, caching and eight-width interaction checks.
- 日本語：結果画面をデザイン稿に合わせ、全幅パネル・上部操作・画像比較・サムネイルを実装。編集復帰と元画像への設定、四言語・テーマ・スマホ・指紋化・キャッシュ・八画面幅と生成/失敗/再試行の検証を追加。
- Tiếng Việt: khớp màn hình kết quả với bản thiết kế gồm bảng toàn chiều rộng, thao tác trên cùng, ảnh so sánh và dải ảnh tham chiếu; hỗ trợ quay lại chỉnh sửa, bốn ngôn ngữ, giao diện thích ứng, dấu vân tay, bộ nhớ đệm và kiểm tra tám kích thước cùng luồng tạo/lỗi/thử lại.

## 2026-11-30 · 收藏页设计稿还原（未发布）

- 中文：按 05 设计图还原收藏页顶栏、标题操作、四类计数、五列横图和爱心/菜单；复用真实素材与详情、复制、入篮、备份、清空撤销及账号隔离。模板和工具按现有数据保持零计数。同步四语、主题、移动端、Go 指纹资源、预缓存和八档浏览器回归。
- English: matched the favorites mockup with heading actions, four category counts, five landscape columns and card menus, preserving real references and existing actions; added four languages, responsive themes, fingerprinting, precaching and eight-width browser checks. Templates and tools show actual zero counts.
- 日本語：お気に入りをデザイン稿に合わせ、操作・四分類件数・五列横画像・ハート/メニューを実装。実素材と既存操作を維持し、四言語・テーマ・スマホ・指紋化・キャッシュ・八画面幅の検証を追加。テンプレートとツールの実数はゼロ。
- Tiếng Việt: khớp trang yêu thích với bản thiết kế gồm thao tác, số lượng bốn danh mục, năm cột ảnh ngang và menu thẻ; giữ dữ liệu thật và thao tác hiện có, hỗ trợ bốn ngôn ngữ, giao diện thích ứng, tài nguyên có dấu vân tay, bộ nhớ đệm và kiểm tra tám độ rộng. Mẫu và công cụ hiển thị số lượng thật bằng không.

## 2026-11-30 · 场景库设计稿还原（未发布）

- 中文：按 04 设计图还原场景库顶栏、环境分类、推荐排序、五列横图与图片数量；接入真实目录，保留原始分类、系列、机位、详情、收藏、复制和参考篮。补充四语、主题、移动端、Go 指纹资源与预缓存，以及八档布局和交互回归。
- English: matched the scene mockup with category chips, recommended ordering, five landscape columns and real image counts; retained catalog filters and reference actions, with four languages, themes, mobile layouts, fingerprinted assets, precaching and eight-width checks.
- 日本語：シーン集をデザイン稿に合わせ、カテゴリ・おすすめ順・五列の横画像・実画像数を実装。元の絞り込みと操作を維持し、四言語・テーマ・スマホ・素材指紋化・キャッシュ・八画面幅の検証を追加。
- Tiếng Việt: khớp thư viện bối cảnh với bản thiết kế gồm danh mục, thứ tự đề xuất, năm cột ảnh ngang và số ảnh thật; giữ bộ lọc và thao tác tư liệu, hỗ trợ bốn ngôn ngữ, giao diện sáng/tối, di động, tài nguyên có dấu vân tay, bộ nhớ đệm và kiểm tra tám độ rộng.

## 2026-11-30 · 人像库设计稿还原（未发布）

- 中文：按 03 设计图还原人像库顶栏、分类标签、下拉筛选、六列竖图、右上角勾选与浮动选材条；接入真实目录、网格/列表切换和确认入篮，保留详情、收藏、复制与跨库导航。新增四语文案、指纹资源/预缓存及八档布局和交互回归。
- English: matched the portrait mockup with six portrait columns, dropdown facets, grid/list views and a floating selection bar; retained real catalog actions and added confirmed basket selection, four languages, fingerprinted assets and eight-width checks.
- 日本語：人物集をデザイン稿に合わせ、六列の縦画像・ドロップダウン・表示切替・選択バーを実装。実データの操作と確認後の参考追加、四言語、素材の指紋化、八画面幅の検証を追加。
- Tiếng Việt: khớp thư viện chân dung với bản thiết kế gồm sáu cột ảnh dọc, bộ lọc thả xuống, đổi cách xem và thanh chọn nổi; giữ thao tác dữ liệu thật, xác nhận thêm vào giỏ, bốn ngôn ngữ, tài nguyên có dấu vân tay và kiểm tra tám độ rộng.

## 2026-11-30 · 服装库设计稿还原（未发布）

- 中文：按 02 设计图还原服装库顶栏、五列方图、分类/色卡/类型筛选、随机按钮与底部星形收藏，接入真实目录及原有复制、选材和试穿。校准品牌、颜色和间距，修正四语布局重叠与色卡弹层焦点，补充八档布局及交互回归。
- English: matched the costume-library mockup with five square image columns, category/color/garment filters and footer favorites; retained real catalog actions, fixed translated layouts and color-popup focus, and added eight-width interaction checks.
- 日本語：衣装集をデザイン稿に合わせ、五列の正方形画像・カテゴリ/色/衣服フィルター・下部のお気に入りを実装。実データの操作を維持し、翻訳時の重なりと色選択のフォーカスを修正、八画面幅の検証を追加。
- Tiếng Việt: khớp thư viện trang phục với bản thiết kế gồm năm cột ảnh vuông, bộ lọc danh mục/màu/loại và sao yêu thích; giữ dữ liệu thật, sửa bố cục bản dịch và tiêu điểm bảng màu, bổ sung kiểm tra tám độ rộng.

## 2026-11-30 · 姿势库设计稿还原（未发布）

- 中文：按 01 设计图还原桌面姿势库的顶栏、四分类、工具栏与六列图库；筛选、收藏、角度、复制和选材继续可用，设置控件共用实例。补齐样式与图标指纹化、缓存及八档布局回归。
- English: matched the desktop pose-library mockup, preserved gallery actions and shared settings, and added fingerprinted assets, caching and eight viewport checks.
- 日本語：デスクトップのポーズ集をデザイン稿に合わせ、既存操作と設定を維持。素材の指紋化・キャッシュ・八画面幅の検証を追加。
- Tiếng Việt: khớp giao diện thư viện tư thế với bản thiết kế, giữ thao tác và cài đặt dùng chung; bổ sung tài nguyên có dấu vân tay, bộ nhớ đệm và kiểm tra tám độ rộng.

## 2026-11-28 · 前台全页视觉美化（未发布）

- 中文：按 UI 设计稿统一前台视觉（顶栏、四组分类卡片、图库、工作台、参考篮、生成记录、个人中心与各类浮层），保留现有信息架构与行为契约；移除个人中心移动端会员营销块。
- English: polished the public UI to match the design mockups while keeping the existing IA and behaviors; removed mobile account VIP marketing chrome.
- 日本語：デザイン稿に合わせて公開 UI を整え、既存の情報設計と挙動は維持。個人センターの会員勧誘ブロックを削除。
- Tiếng Việt: làm đẹp giao diện theo bản thiết kế UI, giữ nguyên kiến trúc thông tin và hành vi; gỡ khối quảng cáo hội viên trên cá nhân di động.

## 2026-11-27 · Go / Gin-Vue-Admin 完整迁移（未发布）

- 验证：本机 Go/真实 MySQL/Redis、管理端、账号、发布回滚、31,861 文件备份恢复及离线 20/20 通过。Go 1.27.4；管理端 npm 漏洞 0、Go 可达漏洞 0。Linux 容器、HTTPS 与生产切换待部署环境验收，详见 [验证记录](docs/migration-validation.md)。

- 中文：后台改为固定版本 GVA，网站成员与管理员隔离，MySQL + Redis 提供账号及同步，保留 R2；11 个 Python 文件替换为 Go 构建、图片、素材、SEO 和校验工具。新增手动发布、版本回滚和 Docker 同域部署。
- English: pinned GVA administration, separate website members, MySQL/Redis, retained R2, Go-only asset/build/SEO tooling, immutable releases and Docker self-hosting.
- 日本語：GVA 管理画面、独立したサイト利用者、MySQL/Redis、R2 維持、全ツールの Go 移行、手動公開・ロールバック・Docker 自前配置。
- Tiếng Việt: quản trị GVA, tài khoản thành viên riêng, MySQL/Redis, giữ R2, chuyển công cụ sang Go, xuất bản phiên bản và tự triển khai Docker.

## 2026-11-27 · 账号与个人中心（未发布）

- 中文：增加用户名密码注册登录、修改密码和退出，无邮箱依赖；“我的”整合 API、18+ 与个人偏好。收藏、参考组合和设置云同步，API Key 加密保存；生成图片继续按账号留在本机。
- English: username/password accounts without email; centralized API, 18+ and preferences; cloud sync for favorites and references, encrypted API keys, and local images separated by account.
- 日本語：メール不要のユーザー名・パスワード認証。API・18+・設定をマイページへ集約し、お気に入りと参考素材を同期。APIキーは暗号化、画像はアカウント別に端末内保存。
- Tiếng Việt: tài khoản tên người dùng/mật khẩu không cần email; quản lý API, 18+ và tùy chọn; đồng bộ mục yêu thích và tư liệu, mã hóa khóa API, ảnh lưu riêng trên thiết bị.

## 2026-11-26 · YIXU 二开版（未发布 / Unreleased）

- 修正素材分类：首页常驻四组分类，与全站素材菜单保持同一层级；移除首页菜单固定展开和隐藏分组标题的规则。分类、标题、筛选和图库对齐，宽屏减少拥挤列数，窄屏保留分组并自动换行。
- 修正「查看已选参考」的位置：顶部入口在页头下方对齐展开，窄屏与窗口变化时限制在视口内；再次点击入口或点击外部可收起。底部参考条保持原有展开位置。
- 动线调整：以「先选参考，再组合生成」为主线，统一参考篮和「去创作」入口；批量与单条选材保持在图库，快速生成降为可选项。往返选材保留上传图、手写提示词及生成设置，超量参考明确提示。
- 独立品牌「衣序 YIXU」：更新站点字标、应用图标、分享图、SEO 与安装名称；保留 PoseWear 上游说明及素材许可。
- 布局收敛为顶部导航、分组分类和完整宽度图库，撤去常驻左右侧栏和手机底部导航。选材仅更新底部紧凑条；参考检查面板按需展开，图库不再随选材重排。
- 工作台采用全宽画布与底部创作输入区，参考入口、提示词、参数和生成集中操作；详细选材、高级参数与最近生成按需展开。手机通过「创作设置／预览」切换，生成时自动展示结果。
- 移除默认叠卡示例和顶部引导条；示例需主动展开，以完整缩略图平铺展示，不重叠、不旋转、不裁切，加载失败可重试。
- 新增 320–1920px 布局回归；同步四语文案、缓存清单和二开设计说明。尚未发布至新域名。
- English: independent YIXU branding, top navigation, a full-width library and a compact reference strip. The studio has a full-width canvas and a bottom creation composer, with edit/preview tabs on mobile. Examples are optional, uncropped and arranged side by side. Existing generation protocols and browser storage are preserved.
- 日本語：YIXU ブランド、上部ナビ、全幅の素材集とコンパクトな参考バー。スタジオは全幅キャンバスと下部の入力エリアを採用し、スマートフォンはタブで切り替え。サンプルは任意で展開し、画像を切り取らず横並びで表示。生成プロトコルとブラウザー保存を維持。
- Tiếng Việt: thương hiệu YIXU độc lập, điều hướng trên cùng, thư viện toàn chiều rộng và thanh tư liệu gọn. Studio có vùng vẽ toàn chiều rộng và khu vực nhập bên dưới; trên điện thoại chuyển bằng tab. Mẫu chỉ mở khi cần, ảnh đặt cạnh nhau và không bị cắt. Giữ nguyên giao thức tạo ảnh và dữ liệu trình duyệt.

[简体中文](#zh) · [English](#en) · [日本語](#ja)

<a id="zh"></a>

## 简体中文

### 2026-11-25 · v1.4.0

- **画师级大图检视台**：新增 2× 缩放拖拽（`Z` / 双击）、水平镜像（`H`）、三分与中心红轴构图参考线（`G`）、灰度明度检查（`B`）、彩色参考图中心加权 5 色自动取色板（点击复制 `#HEX`）及线稿 × 深度图同视角实时卷帘对比（`V`）。
- **全屏速写定时练习（Gesture Studio）**：基于当前筛选结果进入无干扰定时练习，支持 `30s / 60s / 2m / 5m` 与 `5 / 10 / 20 / 无限` 张数、可选柔和提示音、切页防跳帧、镜像 / 参考线 / 灰度 / 线稿深度切换，以及结束后可点击回溯的练习回顾接触表。
- **创作工作台与导航升级**：参考画板显示发送序号（`1/2/3`）与当前机位，支持「换一组」、一键清空并撤销及**一键导出高分参考拼图 PNG**；全局 `⌘K` / `Ctrl+K` 命令面板支持中英日越模糊检索并直达 12 个图库与常用命令；服装/动画服装新增色卡筛选，生成记录页新增模式筛选、关键词搜索与所用参考图溯源。
- **新增越南语（Tiếng Việt）界面与文档**（感谢 [@dung997tb](https://github.com/dung997tb) 贡献 #24）：完整覆盖全部 774 条界面词条、动态格式化文本、CSS 状态文案、移动端 320px/390px 回归测试与 [README.vi.md](README.vi.md)。
- **代码架构重构与文档翻新**：新增 `src/catalog.js` 单一数据源，拆出 `palette.js`、`sketch.js`、`command-palette.js`、`board-export.js` 独立模块并完整解包格式化源码；扁平化去重 `src/style.css`（减少 344 个冗余规则块、统一 12 库 `--cat-color` 色板）；将 `build.py` / `post.py` / `seo.py` 改为显式模块调用并移除 `exec()` 胶水，新增离线构建与 CSP 回归测试接入 CI；四语 README 与高清截图全面翻新。

### 2026-11-24 · v1.3.2

- 官方声明扩围：冒充名单新增 posewear.art（克隆本站并设登录与收费套餐）。重申：官方只有 posewear.pages.dev，免费、无需注册账号、没有收费套餐；凡是要登录、付费的「PoseWear」都是冒充。

### 2026-11-24 · v1.3.1

- 官方声明：官网只有 posewear.pages.dev，没有 Windows / Android 客户端，也不提供 exe、apk 下载；posewear.cn 等站点均为冒充。声明已同步到三语 README 与站内通知区。
- 修复 v1.3.0 的两处回退：本站代理恢复转发任意公网自定义中转（http/https、任意端口，内网地址除外），不再要求部署者逐个登记；图库图片恢复一年期 immutable 缓存，不再每次访问都重新验证。
- 生图请求失败不再静默降级：移除了「自动换接口协议重试」「自动丢掉参考图重试」等多层兜底，只保留图片字段名的一种已知兼容重试，其余错误直接报出。
- 清理失效的三语词条、已下线 UI 的残留样式与过时文案；三语 README 重写。

### 2026-11-24 · v1.3.0

- 在姿势卡片上点编号，可在同一机位的线稿和深度图之间翻面。复制单条或组合提示词会附上所选角度的参考图链接。
- 展开悬浮工作台后仍可浏览图库、切换分类、继续选图。完整工作台默认展示人物、服装和姿势，其余参考图集中在「其他素材」。刷新后可恢复手改提示词、张数和比例。
- 界面支持简体中文、英文和日文。手机支持触屏选材，外观可设为跟随系统、浅色或深色。
- 本地工作台可连接 ComfyUI 或 stable-diffusion.cpp。ComfyUI 内置工作流接受一张参考图，多图可使用自定义工作流。智能体可通过只读 MCP 和选图 Skill 搜索图库、选取机位并组合提示词。

### 2026-11-23 · v1.2.1

- 组合托盘升级为常驻「生图工作台」：常驻悬浮按钮（带已选数量徽章），随时打开拼装；面板内可直接「添加素材」（服装、动画服装、姿势、人像、表情），不必先回图库点选；空组合时有明确的空状态引导。
- 新增 `AGENTS.md` 开发交接手册与 `scripts/sync-r2.py`（R2 图片同步脚本），仓库可完整交付他人接手开发。

### 2026-11-23 · v1.2.0

- 组合托盘新增「简易生图」：在图库里选好服装、姿势、人像、表情，托盘里直接生成图片（可改提示词、选张数和比例），结果可看大图、下载，并自动存入生成记录，不必先进试穿工作台。
- 试穿台打磨：去掉右栏中部的空白占位，生成结果自动滚入视野。
- 全站文案与数据校正：动画服装数量 1320 → 1760（首页统计、meta、公告、页脚统一），页脚补 CharaDB 致谢，隐私说明改正深度姿势分发方式；托盘加高度上限、手机端公告限两行。
- 新增 `tests/v18-quick.js` 覆盖托盘生图全流程。

### 2026-11-23 · v1.1.0

- 修复发型库与动画服装中 CharaDB 部分的图片全部加载失败：本站 CSP 的 `img-src` 白名单漏了热链源站，浏览器直接拦截。构建时改为自动收集数据里的热链源站写入白名单，并新增 `tests/check_csp.py` 守卫，构建后校验全部图片源站。
- 本页 README 同步到当前功能（英文、日文版同步更新）。

### 2026-11-22 · 生成记录页、代理与 Gemini 协议

- 新增「生成记录」页（@OrangeSAM 贡献）：全选批量打包、导出 ZIP（含提示词与参数元数据）、单张重新生成、大图与原图前后对比；记录上限 200 条。
- 修复代理开关对自定义中转不生效：未勾选代理时中转请求直连；代理放行自定义中转的任意端口（官方域名仍限标准 HTTPS，内网地址仍拒绝）。
- 自定义中转新增 Gemini 协议：可选 `models/:generateContent` 调用，鉴权头按协议自动切换。
- 页头宽屏遮挡修复（@yansiao1227 贡献）。

### 2026-11-21 · 七个扩展库上线、图片迁入 R2

- 新增七个栏目：表情 95、发型 122（CharaDB，图片热链原站）、历代服装 57、场景 64、光影 50、道具 32、家具 41；动画服装并入 CharaDB 的 440 套，总数增至 **1760 套**。
- 全站图片改由 Cloudflare R2（`pwimg.0vo.pro`）分发；深度姿势图片改为本站自存，不再热链原站，加载更稳定。
- 修复 Seedream 5.x 参数错误导致生图失败（@COBEZE 贡献）：参数改为仅对 4.x 模型发送。

### 2026-11-19 · 动画服装库上线

- 新增「动画服装」栏目：接入上游 COSTUME-ANIME-DB（[@giaaibusi](https://x.com/giaaibusi)）的 **1320 套**动画风穿搭，与写实服装同为 8 个分类（春 197 / 夏 237 / 秋 230 / 冬 232 / 内衣 197 / 派对礼服 36 / 泳装 52 / 性感 139），每套附中英文提示词。
- 内衣、性感类共 336 套按成人内容处理：默认隐藏，打开顶部「18+」开关后显示（默认公开 984 套）。
- 动画服装支持服装库的全部功能：分类 / 颜色 / 单品筛选、搜索建议、收藏、最近浏览、组合提示词、中英双语详情页与 sitemap；试穿工作台的服装步骤可直接「从动画服装选」。
- 首页新增上线公告条与动画服装计数，页脚与隐私说明补齐来源致谢；`scripts/fetch-assets.py` 新增 `anime` 数据源（顺带修复写实服装漏抓缩略图的问题）。

### 2026-10-31 · 深度姿势

- 新增「深度姿势」栏目：热链上游深度姿势图 288 组 / 1439 张，双人图走 18+ 开关。

<a id="en"></a>

## English

### 2026-11-25 · v1.4.0

- **Artist Lightbox Studio**: added 2× zoom & drag-to-pan (`Z` / double-click), horizontal mirror (`H`), rule-of-thirds and center-axis composition grids (`G`), grayscale luminance study (`B`), center-weighted 5-swatch auto color palette (click to copy `#HEX`), and live same-angle line-art × depth split compare (`V`).
- **Fullscreen Gesture Drawing Studio**: launch distraction-free timed sessions from the current filtered gallery with `30s / 60s / 2m / 5m` timers, `5 / 10 / 20 / Endless` decks, optional chime, tab-switch timer guard, mirror / grid / grayscale / depth-flip tools, and a clickable session recap sheet.
- **Creative Studio & Navigation Upgrades**: reference board cards now show send indices (`1/2/3`) and camera angles, with Shuffle, Clear with Undo, and **one-click high-DPI reference board PNG export**; added the global `⌘K` / `Ctrl+K` Command Palette with multilingual search across all 12 libraries and actions; added visual color swatch filters for outfits, plus mode filters, prompt/model search, and clickable reference thumbnails in Generation History.
- **Vietnamese UI & README (`Tiếng Việt`)** (contributed by [@dung997tb](https://github.com/dung997tb) in #24): full coverage across all 774 UI dictionary keys, dynamic formatters, CSS status copy, 320px/390px mobile locale tests, and [README.vi.md](README.vi.md).
- **Architecture Refactor & README Renovation**: consolidated registries into `src/catalog.js`, extracted `palette.js`, `sketch.js`, `command-palette.js`, and `board-export.js`, unpacked and formatted monolithic scripts, flattened `src/style.css` (−344 redundant blocks, unified `--cat-color` palette), replaced Python `exec()` glue in `build.py` / `post.py` / `seo.py` with explicit module calls and CI pipeline/CSP tests, and renovated all four READMEs with Retina screenshots.

### 2026-11-24 · v1.3.2

- Impersonation notice expanded: posewear.art (a clone with sign-in and paid plans) is now named too. The only official site is posewear.pages.dev — free, with no accounts and no paid plans; any "PoseWear" asking you to sign in or pay is an impostor.

### 2026-11-24 · v1.3.1

- Fixes two v1.3.0 regressions: the site proxy again forwards to any public custom relay (http/https, any port, private addresses excluded) instead of requiring per-endpoint registration, and gallery images are back to one-year immutable caching instead of revalidating on every visit.
- Generation failures no longer degrade silently: the layered fallbacks that switched API protocols or dropped reference images are gone. One known compatibility retry (the alternate image field name) remains; everything else surfaces as an error.
- Removed stale trilingual dictionary entries, dead styles from retired UI, and outdated copy; rewrote the three READMEs.

### 2026-11-24 · v1.3.0

- Click a pose card’s ID to flip between its line drawing and depth map at the same camera angle. Copying a single or mixed prompt includes image links for the selected views.
- Keep the floating studio open while browsing, switching collections and adding references. The full studio groups portraits, outfits and poses first, with other materials in one section. Edited prompts, image count and aspect ratio survive a refresh.
- Choose Simplified Chinese, English or Japanese, and use the touch controls to pick references on a phone. Appearance can follow the system or use light or dark mode.
- Connect the local studio to ComfyUI or stable-diffusion.cpp. The included ComfyUI workflow accepts one reference image. Custom workflows can use multiple images. The read-only MCP server and reference selection skill let agents search the gallery, choose views and assemble prompts.

### 2026-11-23 · v1.2.1

- The combo tray is now a persistent floating "Image Workbench": a floating button (with a selected-count badge) opens it from anywhere; you can add materials (outfits, anime outfits, poses, portraits, expressions) right inside the panel via the picker, with a clear empty state to get started.
- Added `AGENTS.md` (developer handover manual) and `scripts/sync-r2.py` (R2 image sync) so the repo can be handed over wholesale.

### 2026-11-23 · v1.2.0

- The combo tray now generates images directly: pick outfits, poses, portraits and expressions in the galleries, then generate right inside the tray (editable prompt, count and aspect ratio). Results open full-size, download, and are saved to the generation history automatically — no trip to the studio required.
- Studio polish: removed the empty spacer in the right column; results scroll into view when ready.
- Site-wide copy and data corrections: anime outfits 1320 → 1760 (hero stats, meta, announcement, footer), CharaDB credited in the footer, privacy note corrected for depth-pose delivery; tray height capped with internal scrolling, announcement clamped to two lines on mobile.
- New `tests/v18-quick.js` covers the full tray generation flow.

### 2026-11-23 · v1.1.0

- Fixed every hairstyle image (and the CharaDB part of anime outfits) failing to load: the site's CSP `img-src` allowlist was missing the hotlinked origin, so browsers blocked them all. The build now collects hotlink origins from the data automatically, and `tests/check_csp.py` guards the allowlist after each build.
- READMEs (Chinese / English / Japanese) brought up to date with the current feature set.

### 2026-11-22 · History page, proxy fix, Gemini protocol for relays

- New **Generation history** page (contributed by @OrangeSAM): select-all batch download, ZIP export with prompt/parameter metadata, single-item regeneration, before/after comparison; capped at 200 entries.
- Fixed the proxy toggle being ignored for custom relays: unticked now means direct connections; the proxy allows any port for custom relays (official domains stay HTTPS-only, private addresses stay blocked).
- Custom relays gain the Gemini protocol (`models/:generateContent`, auth header switches automatically).
- Wide-screen header overlap fix (contributed by @yansiao1227).

### 2026-11-21 · Seven extension libraries, images move to R2

- Seven new tabs: expressions (95), hairstyles (122, from CharaDB, images hotlinked), historical outfits (57), scenes (64), lighting (50), props (32), furniture (41). Anime outfits absorb 440 CharaDB sets, growing to **1,760**.
- All images are now served from Cloudflare R2 (`pwimg.0vo.pro`); depth-pose images are self-hosted instead of hotlinked, which loads more reliably.
- Fixed Seedream 5.x generation failures (contributed by @COBEZE): 5.x-only parameters are now sent to 4.x models only.

### 2026-11-19 · Anime outfits library

- New **Anime outfits** tab: 1,320 anime-style outfits from COSTUME-ANIME-DB by [@giaaibusi](https://x.com/giaaibusi), in the same 8 categories as the outfit library (spring 197 / summer 237 / autumn 230 / winter 232 / lingerie 197 / party 36 / swimwear 52 / sexy 139), each with Chinese and English prompts.
- Lingerie and sexy categories (336 items) are treated as adult content: hidden by default behind the 18+ toggle (984 public items).
- Anime outfits support the full outfit feature set: category / colour / item filters, search suggestions, favourites, recent views, prompt combos, bilingual detail pages and sitemap; the try-on studio can pick anime outfits directly from the garment step.
- Homepage announcement bar and anime counts added; `scripts/fetch-assets.py` gains an `anime` source (and now also fetches the outfit thumbnails it used to miss).

### 2026-10-31 · Depth poses

- New **Depth poses** tab: 288 sets / 1,439 hotlinked depth-pose images; two-person images sit behind the 18+ toggle.

<a id="ja"></a>

## 日本語

### 2026-11-25 · v1.4.0

- **作画向けプレビュービューア**：2× 拡大＆ドラッグ移動（`Z`／ダブルクリック）、左右反転（`H`）、三分割・中央赤軸構図ガイド（`G`）、グレースケール明度確認（`B`）、カラー写真からの中央重視 5 色自動パレット抽出（クリックで `#HEX` コピー）、同アングル線画 × 深度マップのリアルタイム重ね比較（`V`）を追加。
- **全画面クロッキー練習（Gesture Studio）**：絞り込み中の素材集からそのまま集中練習を開始可能。`30s / 60s / 2m / 5m` タイマー、`5 / 10 / 20 / 無制限` 枚数、チャイム音、タブ切替時のタイマー保護、反転／ガイド／明度／深度切替、終了後のクリック可能な振り返り一覧を搭載。
- **創作スタジオとナビゲーション強化**：リファレンスボードに送信番号（`1/2/3`）とアングルを表示し、「別の組み合わせ」、元に戻せる一括クリア、**高解像度ボード PNG 書き出し**に対応。どこからでも開ける `⌘K` / `Ctrl+K` コマンドパレット、衣装の色スウォッチ絞り込み、生成履歴のモード絞り込み・検索・使用参考画像サムネイルを追加。
- **ベトナム語（Tiếng Việt）UI と README を追加**（[@dung997tb](https://github.com/dung997tb) による #24 コントリビュート）：全 774 件の UI 辞書、動的フォーマット、CSS 文言、320px/390px モバイル回帰テストおよび [README.vi.md](README.vi.md) を完全対応。
- **アーキテクチャ刷新と README 全面改訂**：`src/catalog.js` への設定集約、`palette.js` / `sketch.js` / `command-palette.js` / `board-export.js` のモジュール分離とソース整形、`src/style.css` の平坦化・重複削減（−344 ブロック、`--cat-color` 統一）、`build.py` / `post.py` / `seo.py` の `exec()` 撤廃と CI ビルド／CSP テスト追加、4 言語 README と高解像度スクリーンショットを刷新。

### 2026-11-24 · v1.3.2

- 偽サイト声明を拡充：posewear.art（ログインと有料プラン付きのクローン）を追加。公式は posewear.pages.dev のみ、無料でアカウントも有料プランもありません。ログインや支払いを求める「PoseWear」はすべて偽物です。

### 2026-11-24 · v1.3.1

- v1.3.0 の2つの後退を修正：サイトプロキシは、デプロイ担当者による個別登録を必要とせず、任意の公開カスタム中継（http/https・任意ポート、プライベートアドレス除く）へ再び転送します。ギャラリー画像も、毎回再検証する方式から1年間の immutable キャッシュに戻しました。
- 生成失敗時のサイレントな縮退を廃止：「API 方式を自動で切り替えて再試行」「参照画像を落として再試行」といった多段フォールバックを削除しました。残るのは画像フィールド名の既知の互換リトライのみで、それ以外はエラーとして表示します。
- 古くなった三言語辞書の項目、廃止した UI の残留スタイル、古い文案を整理し、3言語の README を書き直しました。

### 2026-11-24 · v1.3.0

- ポーズカードの番号を押すと、同じアングルの線画と深度画像を切り替えられます。単体または組み合わせたプロンプトをコピーすると、選んだアングルの参考画像リンクも付きます。
- フローティングスタジオを開いたまま、ライブラリを切り替えて素材を追加できます。スタジオでは人物・衣装・ポーズを先頭に置き、それ以外の参考画像を「その他の素材」にまとめました。再読み込み後も編集したプロンプト、枚数、縦横比を復元できます。
- 表示言語を簡体字中国語・英語・日本語から選べます。スマートフォンではタッチ操作で素材を選択でき、外観はシステム設定・ライト・ダークから選べます。
- ローカルスタジオから ComfyUI または stable-diffusion.cpp に接続できます。付属の ComfyUI ワークフローは参考画像 1 枚用です。複数枚を使う場合はカスタムワークフローを指定できます。読み取り専用 MCP と素材選択用スキルを使うと、エージェントから素材の検索、アングルの選択、プロンプトの組み合わせができます。

### 2026-11-23 · v1.2.1

- コンボトレイが常駐の「画像生成ワークベンチ」に：フローティングボタン（選択数のバッジ付き）からいつでも開け、パネル内で素材（衣装・アニメ衣装・ポーズ・ポートレート・表情）を直接追加できます。空のときは空状態の案内が表示されます。
- 開発引き継ぎマニュアル `AGENTS.md` と R2 画像同期スクリプト `scripts/sync-r2.py` を追加し、リポジトリ全体を引き継げるようにしました。

### 2026-11-23 · v1.2.0

- コンボトレイで直接画像生成が可能に：ギャラリーで服・ポーズ・ポートレート・表情を選ぶと、トレイの中でそのまま生成できます（プロンプト編集、枚数と比率の選択に対応）。結果は拡大表示とダウンロードができ、生成履歴にも自動保存されます。
- 試着台の調整：右カラムの空白スペーサーを除去し、生成結果が自動で表示位置までスクロールするようになりました。
- サイト全体の文案とデータを修正：アニメ服の点数を 1320 → 1760 に統一（統計・meta・お知らせ・フッター）、フッターに CharaDB のクレジットを追加、プライバシー説明の深度ポーズ配信方式を修正。トレイに高さ上限を追加し、モバイルのお知らせを 2 行に制限。
- トレイ生成フロー全体をカバーする `tests/v18-quick.js` を追加。

### 2026-11-23 · v1.1.0

- ヘアスタイルの全画像（およびアニメ服の CharaDB 分）が読み込めなかった問題を修正：サイトの CSP の `img-src` 許可リストにホットリンク先のオリジンが欠けており、ブラウザがすべてブロックしていました。ビルド時にデータからホットリンクのオリジンを自動収集して許可リストへ書き込むようになり、`tests/check_csp.py` がビルド後に検証します。
- README（中国語／英語／日本語）を現在の機能に合わせて更新。

### 2026-11-22 · 生成履歴ページ、プロキシ修正、リレーの Gemini プロトコル

- 新しい **生成履歴** ページ（@OrangeSAM によるコントリビュート）：全選択の一括ダウンロード、プロンプト／パラメータのメタデータ付き ZIP エクスポート、1 件ごとの再生成、元写真とのビフォーアフター比較。上限 200 件。
- カスタムリレーでプロキシのトグルが効かなかった問題を修正：オフの場合は直接接続に。プロキシはリレーの任意ポートを許可（公式ドメインは HTTPS のみ、プライベートアドレスは引き続きブロック）。
- カスタムリレーに Gemini プロトコル（`models/:generateContent`、認証ヘッダーは自動切替）を追加。
- ワイド画面でヘッダーが重なる問題を修正（@yansiao1227 によるコントリビュート）。

### 2026-11-21 · 7 つの拡張ライブラリ、画像を R2 へ移行

- 新しいタブ 7 つ：表情 95、ヘアスタイル 122（CharaDB、画像はホットリンク）、歴史服装 57、シーン 64、ライティング 50、小道具 32、家具 41。アニメ服に CharaDB の 440 点が加わり、合計 **1,760 点**に。
- 全画像の配信を Cloudflare R2（`pwimg.0vo.pro`）に移行。深度ポーズ画像はホットリンクをやめて自前ホスティングにし、読み込みが安定しました。
- Seedream 5.x で生成が失敗する問題を修正（@COBEZE によるコントリビュート）：5.x 向けパラメータは 4.x モデルにのみ送るようになりました。

### 2026-11-19 · アニメ服ライブラリ

- 新しい **アニメ服** タブ：[@giaaibusi](https://x.com/giaaibusi) による COSTUME-ANIME-DB から 1,320 点のアニメ風の服装を、服装ライブラリと同じ 8 カテゴリー（春 197 / 夏 237 / 秋 230 / 冬 232 / ランジェリー 197 / パーティー 36 / 水着 52 / セクシー 139）で収録。それぞれ中国語と英語のプロンプト付き。
- ランジェリーとセクシーのカテゴリー（336 点）はアダルトコンテンツとして扱われ、既定では 18+ トグルの背後に隠されています（公開アイテムは 984 点）。
- アニメ服は服装の全機能に対応：カテゴリー／色／アイテムのフィルター、検索候補、お気に入り、最近の閲覧、プロンプトの組み合わせ、バイリンガルの詳細ページとサイトマップ。試着スタジオでは、衣装のステップからアニメ服を直接選べます。
- ホームページのお知らせバーとアニメの点数を追加。`scripts/fetch-assets.py` に `anime` ソースを追加（これまで取得できていなかった服装のサムネイルも取得するようになりました）。

### 2026-10-31 · 深度ポーズ

- 新しい **深度ポーズ** タブ：288 セット / 1,439 点のホットリンクされた深度ポーズ画像。2 人の画像は 18+ トグルの背後にあります。
