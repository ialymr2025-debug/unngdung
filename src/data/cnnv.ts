// Tự sinh từ "Quy dinh chuc nang, nhiem vu cua cac don vi (sau hop).doc" —
// Quy định chức năng, nhiệm vụ các phòng, phân xưởng Công ty Thủy điện Ialy
// (hiệu lực 01/01/2026, thay thế QĐ 278/QĐ-TĐIAL ngày 23/6/2025).
export interface CnnvTask { no: string; text: string }
export interface CnnvUnit { article: number; name: string; func: string; tasks: CnnvTask[] }
export interface CnnvSection { title: string; items: string[] }

export const CNNV_META = {
  title: 'Quy định chức năng, nhiệm vụ của các phòng, phân xưởng trực thuộc Công ty Thủy điện Ialy',
  effective: '01/01/2026',
  replaces: 'QĐ số 278/QĐ-TĐIAL ngày 23/6/2025',
  bases: [
    'QĐ số 218/QĐ-EVN ngày 27/5/2019 của HĐTV EVN — Quy chế tổ chức và hoạt động Công ty Thủy điện Ialy',
    'QĐ số 153/QĐ-HĐTV ngày 06/6/2025 của HĐTV EVN — sửa đổi, bổ sung Quy chế tổ chức và hoạt động',
  ],
};

export const CNNV_UNITS: CnnvUnit[] = [
  {
    "article": 3,
    "name": "Phòng Hành chính và Lao động",
    "func": "Tham mưu giúp việc cho Giám đốc Công ty quản lý, điều hành các lĩnh vực công tác: Công tác hành chính quản trị; Công tác tổ chức, cán bộ, lao động và đào tạo; Công tác thanh tra, bảo vệ, pháp chế.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Thực hiện công tác Hành chính, quản trị, cung ứng công cụ, dụng cụ phục vụ công tác quản lý; văn thư, lưu trữ; vệ sinh lao động, y tế cơ quan; quản lý công tác vệ sinh công nghiệp, vệ sinh và cảnh quan môi trường. Quản lý, điều hành, bảo trì phương tiện vận tải đường bộ."
      },
      {
        "no": "2.2",
        "text": "Công tác tổ chức, cán bộ; lao động tiền lương; đào tạo phát triển nguồn nhân lực; thi đua, khen thưởng."
      },
      {
        "no": "2.3",
        "text": "Công tác thanh tra, pháp chế; giải quyết khiếu nại, tố cáo, phòng chống tham nhũng, tiêu cực, lãng phí; cải cách hành chính, văn hóa doanh nghiệp; giấy chứng nhận đăng ký doanh nghiệp, giấy phép, chứng chỉ hành nghề theo ngành, nghề kinh doanh của Công ty; hệ thống quản lý chất lượng theo tiêu chuẩn ISO 9001 và công cụ thực hành tốt 5S; công tác truyền thông, tổ chức tham quan du lịch công trình thủy điện."
      },
      {
        "no": "2.4",
        "text": "Công tác bảo vệ an ninh, quân sự địa phương, phòng cháy chữa cháy và cứu nạn cứu hộ"
      },
      {
        "no": "2.5",
        "text": "Quản lý đất đai thuộc văn phòng Công ty và các khu tập thể. Quản lý hành chính, sửa chữa điện, nước và các hư hỏng nhỏ ngoài kế hoạch các công trình gồm: trụ sở (AK), văn phòng Công ty; Các chốt bảo vệ; Đài tưởng niệm; Các khu tập thể CNVH."
      },
      {
        "no": "2.6",
        "text": "Lập yêu cầu về kỹ thuật phục vụ các gói thầu (mua sắm hàng hóa, dịch vụ phi tư vấn đơn giản) phục vụ công tác hành chính và lao động."
      }
    ]
  },
  {
    "article": 4,
    "name": "Phòng Kế hoạch và Vật tư",
    "func": "Tham mưu giúp việc cho Giám đốc Công ty quản lý, điều hành các lĩnh vực công tác: Kế hoạch sản xuất kinh doanh; Quản lý đấu thầu; Quản lý và cung ứng vật tư thiết bị; Kinh doanh phụ.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Chủ trì tổ chức lập kế hoạch sản xuất kinh doanh (SXKD) hàng năm của Công ty và trình duyệt; triển khai thực hiện kế hoạch SXKD đã được duyệt."
      },
      {
        "no": "2.2",
        "text": "Quản lý và cung ứng vật tư thiết bị; tiếp nhận, quản lý, thực hiện các thủ tục thanh lý chất thải nguy hại sau sửa chữa đúng quy định."
      },
      {
        "no": "2.3",
        "text": "Chủ trì lập dự toán mua sắm vật tư thiết bị/công cụ, dịch vụ mua ngoài; dự toán sửa chữa lớn, SCTX; sơ bộ tổng mức đầu tư dự án đầu tư xây dựng, mua sắm tài sản."
      },
      {
        "no": "2.4",
        "text": "Chủ trì thực hiện điều hòa vốn sửa chữa lớn tài sản cố định, điều hòa vốn giữa các hạng mục/dự án đầu tư xây dựng sử dụng vốn tự có của EVN trong kế hoạch được EVN giao;"
      },
      {
        "no": "2.5",
        "text": "Thẩm tra phần dự toán trong các hồ sơ do đơn vị tư vấn (thuê ngoài) lập: nhiệm vụ khảo sát, nhiệm vụ thiết kế; báo cáo kinh tế kỹ thuật; hồ sơ thiết kế kỹ thuật; hồ sơ thiết kế bản vẽ thi công;"
      },
      {
        "no": "2.6",
        "text": "Phối hợp phòng Kỹ thuật và An toàn thẩm tra báo cáo kinh tế kỹ thuật cho các dự án đầu tư xây dựng."
      },
      {
        "no": "2.7",
        "text": "Quản lý công tác đấu thầu và hợp đồng."
      },
      {
        "no": "2.8",
        "text": "Chủ trì công tác quản trị rủi ro của Công ty, trên cơ sở các rủi ro được đánh giá, kiểm soát của từng lĩnh vực, từng đơn vị."
      },
      {
        "no": "2.9",
        "text": "Lập hồ sơ dự thầu, thanh, quyết toán phục vụ công tác kinh doanh phụ."
      }
    ]
  },
  {
    "article": 5,
    "name": "Phòng Kỹ thuật và An toàn",
    "func": "Tham mưu giúp việc cho Giám đốc Công ty quản lý, điều hành các lĩnh vực công tác: Quản lý kỹ thuật sản xuất; Quản lý công tác an toàn; Công tác bảo vệ môi trường; Công tác khoa học công nghệ, chuyển đổi số và đổi mới sáng tạo; Công tác đảm bảo an ninh mạng và an toàn thông tin.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Thực hiện công tác quản lý kỹ thuật sản xuất theo các quy định và phân cấp của EVN nhằm đảm bảo đáp ứng các chỉ tiêu đánh giá hiệu quả hoạt động, độ tin cậy vận hành do EVN giao."
      },
      {
        "no": "2.2",
        "text": "Chủ trì thẩm tra, trình cấp thẩm quyền phê duyệt danh mục sửa chữa lớn, SCTX; phương án kỹ thuật/thiết kế kỹ thuật (nếu phức tạp) đối với các danh mục sửa chữa lớn phần thiết bị công nghệ; chủ trì thẩm định về kỹ thuật nhiệm vụ khảo sát thiết kế, Báo cáo kinh tế kỹ thuật đối với các dự án đầu tư xây dựng, mua sắm tài sản thiết bị công nghệ tại Công ty."
      },
      {
        "no": "2.3",
        "text": "Chủ trì thẩm tra, trình phê duyệt hồ sơ thi công, hồ sơ nghiệm thu đối với các danh mục sửa chữa lớn, dự án đầu tư xây dựng, mua sắm tài sản thiết bị công nghệ."
      },
      {
        "no": "2.4",
        "text": "Lập yêu cầu về kỹ thuật phục vụ các gói thầu (mua sắm hàng hóa, dịch vụ tư vấn, dịch vụ phi tư vấn; xây lắp) phần thiết bị công nghệ phục vụ sửa chữa, đầu tư."
      },
      {
        "no": "2.5",
        "text": "Quản lý công tác an toàn lao động. Thường trực quản lý hệ thống chất lượng HSE. Chủ trì công tác điều tra sự cố thiết bị công nghệ."
      },
      {
        "no": "2.6",
        "text": "Chủ trì quản lý các chỉ tiêu bảo vệ môi trường, hướng dẫn, kiểm tra, đôn đốc các đơn vị thực hiện bảo vệ môi trường theo quy định của pháp luật; quản lý công tác khoa học công nghệ, chuyển đổi số và đổi mới sáng tạo, sử dụng năng lượng tiết kiệm và hiệu quả."
      },
      {
        "no": "2.7",
        "text": "Chủ trì công tác đảm bảo an ninh mạng và an toàn thông tin (bao gồm cả ISO 27001) gồm: Quản lý các chỉ tiêu chấm điểm hiệu quả về an toàn thông tin; Thiết kế kiến trúc mạng an toàn, quản lý phòng máy chủ hệ thống mạng CNTT văn phòng, kiểm soát truy cập người dùng và quy trình theo quy định."
      }
    ]
  },
  {
    "article": 6,
    "name": "Phòng Tài chính Kế toán",
    "func": "Tham mưu cho Giám đốc trong việc quản lý, điều hành công tác tài chính kế toán theo đúng quy định của Pháp luật.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Thực hiện chế độ hạch toán kế toán, báo cáo tài chính, báo cáo thống kê tháng, quý, năm, các chế độ quản lý tài chính (tài sản, nguồn vốn...) theo quy định của pháp luật và của EVN."
      },
      {
        "no": "2.2",
        "text": "Thực hiện nghĩa vụ nộp ngân sách nhà nước theo quy định của pháp luật."
      },
      {
        "no": "2.3",
        "text": "Chủ trì việc thanh lý xử lý tài sản thuộc thẩm quyền của Giám đốc Công ty."
      },
      {
        "no": "2.4",
        "text": "Chủ trì công tác thẩm tra tất cả dự toán (Trừ các dự toán Công ty đã thuê tư vấn lập và Kiểm tra."
      },
      {
        "no": "2.5",
        "text": "Chủ trì kiểm soát tuân thủ của Công ty, trên cơ sở tổng hợp kết quả kiểm soát tuân thủ của từng đơn vị."
      }
    ]
  },
  {
    "article": 7,
    "name": "Phòng CBSX NMTĐ Ialy mở rộng",
    "func": "Tham mưu cho Giám đốc trong việc tổ chức thực hiện công tác CBSX các dự án nhà máy thủy điện mở rộng.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Tổ chức biên soạn các quy trình vận hành các hệ thống thiết bị của nhà máy."
      },
      {
        "no": "2.2",
        "text": "Tham gia giám sát lắp đặt thiết bị, chạy thử, nghiệm thu từng phần và toàn bộ nhà máy."
      },
      {
        "no": "2.3",
        "text": "Tổ chức tiếp nhận chuyển giao công nghệ, vận hành thử nghiệm, tiếp nhận bàn giao nhà máy."
      }
    ]
  },
  {
    "article": 8,
    "name": "Phân xưởng Vận hành Ialy",
    "func": "Quản lý vận hành hệ thống thiết bị thuộc dây chuyền sản xuất của nhà máy Thủy điện Ialy và nhà máy Thủy điện Ialy mở rộng.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Quản lý vận hành toàn bộ các hệ thống, thiết bị, công trình thuộc dây chuyền sản xuất của nhà máy Thủy điện Ialy và nhà máy Ialy mở rộng (trừ hệ thống thiết bị quan trắc công trình, thiết bị tràn Ialy, thiết bị nâng chuyển)."
      },
      {
        "no": "2.2",
        "text": "Đào tạo và phát triển nguồn nhân lực quản lý vận hành các nhà máy Thủy điện."
      },
      {
        "no": "2.3",
        "text": "Phối hợp lập danh mục, hồ sơ phục vụ lập kế hoạch sửa chữa thiết bị công nghệ, phương án kỹ thuật SCL, SCTX, xử lý sự cố thiết bị công nghệ; biên bản khảo sát, phân tích RCM."
      },
      {
        "no": "2.4",
        "text": "Chủ trì lập đề cương nhiệm vụ kỹ thuật dự án đầu tư xây dựng, mua sắm tài sản thiết bị công nghệ."
      },
      {
        "no": "2.5",
        "text": "Thực hiện công tác giám sát, chạy thử, tham gia nghiệm thu đưa thiết bị thuộc quyền quản lý vào vận hành sau sửa chữa."
      },
      {
        "no": "2.6",
        "text": "Thực hiện công tác an toàn, vệ sinh lao động; phòng chống cháy nổ, bảo vệ môi trường; phòng chống thiên tai tại Nhà máy Thủy điện Ialy và Ialy mở rộng."
      },
      {
        "no": "2.7",
        "text": "Thực hiện quy trình vận hành đơn hồ, liên hồ chứa trong mùa cạn theo quy định."
      },
      {
        "no": "2.8",
        "text": "Quản lý hành chính các công trình phục vụ sản xuất thuộc nhà máy Thủy điện Ialy, Ialy mở rộng, bao gồm nhà điều hành sản xuất (PK), nhà trực trạm OPY 500kV."
      }
    ]
  },
  {
    "article": 9,
    "name": "Phân xưởng Vận hành Sê San 3",
    "func": "Quản lý vận hành hệ thống thiết bị thuộc dây chuyền sản xuất của Nhà máy Thủy điện Sê San 3.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Quản lý, vận hành toàn bộ các hệ thống, thiết bị, công trình thuộc dây chuyền sản xuất của nhà máy Thủy điện Sê San 3 (không bao gồm thiết bị nâng chuyển)."
      },
      {
        "no": "2.2",
        "text": "Đào tạo và phát triển nguồn nhân lực quản lý vận hành các nhà máy Thủy điện."
      },
      {
        "no": "2.3",
        "text": "Phối hợp lập danh mục, hồ sơ phục vụ lập kế hoạch sửa chữa thiết bị công nghệ, phương án kỹ thuật SCL, SCTX, xử lý sự cố thiết bị công nghệ; biên bản khảo sát, phân tích RCM."
      },
      {
        "no": "2.4",
        "text": "Chủ trì lập đề cương nhiệm vụ kỹ thuật dự án đầu tư xây dựng, mua sắm tài sản thiết bị công nghệ."
      },
      {
        "no": "2.5",
        "text": "Thực hiện công tác giám sát, chạy thử, tham gia nghiệm thu đưa thiết bị thuộc quyền quản lý vào vận hành sau sửa chữa, cải tạo, nâng cấp."
      },
      {
        "no": "2.6",
        "text": "Thực hiện công tác an toàn, vệ sinh lao động; phòng chống cháy nổ, bảo vệ môi trường; phòng chống thiên tai Nhà máy Thủy điện Sê San 3."
      },
      {
        "no": "2.7",
        "text": "Thực hiện quy trình vận hành đơn hồ, liên hồ chứa theo quy định."
      },
      {
        "no": "2.8",
        "text": "Quản lý hành chính công trình phục vụ sản xuất thuộc Nhà máy Thủy điện Sê San 3 gồm nhà điều hành sản xuất, nhà nghỉ ca vận hành."
      }
    ]
  },
  {
    "article": 10,
    "name": "Phân xưởng Vận hành Pleikrông",
    "func": "Quản lý vận hành hệ thống thiết bị thuộc dây chuyền sản xuất của Nhà máy Thủy điện Pleikrông",
    "tasks": [
      {
        "no": "2.1",
        "text": "Quản lý vận hành toàn bộ các hệ thống, thiết bị, công trình thuộc dây chuyền sản xuất của nhà máy Thủy điện Pleikrông (trừ thiết bị tràn Pleikrông, thiết bị nâng chuyển)."
      },
      {
        "no": "2.2",
        "text": "Đào tạo và phát triển nguồn nhân lực quản lý vận hành các nhà máy Thủy điện."
      },
      {
        "no": "2.3",
        "text": "Phối hợp lập danh mục, hồ sơ phục vụ lập kế hoạch sửa chữa thiết bị công nghệ, phương án kỹ thuật SCL, SCTX, xử lý sự cố thiết bị công nghệ; biên bản khảo sát, phân tích RCM."
      },
      {
        "no": "2.4",
        "text": "Chủ trì lập đề cương nhiệm vụ kỹ thuật dự án đầu tư xây dựng, mua sắm tài sản thiết bị công nghệ."
      },
      {
        "no": "2.5",
        "text": "Thực hiện công tác giám sát, chạy thử, tham gia nghiệm thu đưa thiết bị thuộc quyền quản lý vào vận hành sau sửa chữa, cải tạo, nâng cấp."
      },
      {
        "no": "2.6",
        "text": "Thực hiện công tác an toàn, vệ sinh lao động; phòng chống cháy nổ, bảo vệ môi trường; phòng chống thiên tai tại Nhà máy Thủy điện Pleikrông."
      },
      {
        "no": "2.7",
        "text": "Thực hiện quy trình vận hành đơn hồ, liên hồ chứa trong mùa cạn theo quy định."
      },
      {
        "no": "2.8",
        "text": "Quản lý hành chính công trình phục vụ sản xuất thuộc nhà máy Thủy điện Pleikrông gồm nhà điều hành sản xuất, nhà nghỉ ca vận hành."
      }
    ]
  },
  {
    "article": 11,
    "name": "Phân xưởng Thủy công",
    "func": "Quản lý vận hành, đảm bảo an toàn đập, hồ chứa nước; Quản lý kỹ thuật công trình xây dựng; công tác phòng chống thiên tai & tìm kiếm cứu nạn.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Quản lý an toàn đập, hồ chứa nước."
      },
      {
        "no": "2.2",
        "text": "Quản lý vận hành hệ thống thiết bị quan trắc công trình, thiết bị tràn Ialy, Pleikrông; thực hiện điều tiết hồ chứa Ialy và Pleikrông trong mùa lũ."
      },
      {
        "no": "2.3",
        "text": "Quản lý kỹ thuật các công trình xây dựng, nhà cửa, kiến trúc của Công ty."
      },
      {
        "no": "2.4",
        "text": "Quản lý và tổ chức thực hiện công tác phòng chống thiên tai và tìm kiếm cứu nạn."
      },
      {
        "no": "2.5",
        "text": "Quản lý đất đai thuộc khu vực các nhà máy và các hồ chứa."
      },
      {
        "no": "2.6",
        "text": "Quản lý hành chính, quản lý vận hành phương tiện vận chuyển đường thủy."
      },
      {
        "no": "2.7",
        "text": "Thực hiện công tác an toàn, vệ sinh lao động, phòng chống cháy nổ thiết bị thuộc các hệ thống được phân giao quản lý, vận hành."
      },
      {
        "no": "2.8",
        "text": "Lập yêu cầu về kỹ thuật phục vụ các gói thầu (dịch vụ tư vấn, dịch vụ phi tư vấn, xây lắp, mua sắm) phần xây dựng, quản lý hồ đập."
      }
    ]
  },
  {
    "article": 12,
    "name": "Phân xưởng Sửa chữa",
    "func": "Sửa chữa, bảo dưỡng, đại tu, cải tạo, nâng cấp thiết bị điện, cơ khí, điều khiển, tự động hóa trong toàn Công ty; thí nghiệm thiết bị điện - hóa, gia công, phục hồi thiết bị; quản lý vận hành và xử lý sự cố hệ thống viễn thông.",
    "tasks": [
      {
        "no": "2.1",
        "text": "Tổ chức thực hiện công tác sửa chữa, bảo dưỡng, đại tu, cải tạo, nâng cấp các thiết bị điện, tự động, điều khiển, thiết bị cơ khí thủy lực, thí nghiệm hiệu chỉnh thiết bị điện, gia công, phục hồi thiết bị trong toàn Công ty. Tham gia nghiệm thu đưa thiết bị vào vận hành sau sửa chữa."
      },
      {
        "no": "2.2",
        "text": "Đào tạo và phát triển nguồn nhân lực về sửa chữa, bảo dưỡng các nhà máy Thủy điện."
      },
      {
        "no": "2.3",
        "text": "Quản lý sử dụng hiệu quả các trang thiết bị, dụng cụ phục vụ công tác sửa chữa, thử nghiệm. Quản lý hành chính các buồng phòng được giao sử dụng."
      },
      {
        "no": "2.4",
        "text": "Chủ trì lập danh mục, biên bản khảo sát, phân tích RCM, hồ sơ phục vụ lập kế hoạch sửa chữa thiết bị công nghệ."
      },
      {
        "no": "2.5",
        "text": "Chủ trì lập phương án kỹ thuật SCL, SCTX, xử lý sự cố, xử lý khiếm khuyết toàn bộ các hệ thống, thiết bị thuộc dây chuyền sản xuất của các nhà máy."
      },
      {
        "no": "2.6",
        "text": "Lập PATCTC&BPKTAT, phương án tự thực hiện sửa chữa; bố trí đầy đủ nguồn lực để tổ chức thực hiện hoàn thành công việc được giao."
      },
      {
        "no": "2.7",
        "text": "Phối hợp với các PXVH xử lý các hư hỏng nhỏ của công trình phục vụ sản xuất thuộc nhà máy Thủy điện Ialy, Ialy mở rộng, Sê San 3 và Pleikrông gồm nhà trực Trạm OPY 500kV, nhà điều hành sản xuất, nhà nghỉ ca vận hành."
      },
      {
        "no": "2.8",
        "text": "Phối hợp đánh giá chất lượng vật tư trong kho."
      },
      {
        "no": "2.9",
        "text": "Quản lý, tổ chức hoạt động Phòng thử nghiệm của Công ty."
      },
      {
        "no": "2.10",
        "text": "Quản lý vận hành, quản lý kỹ thuật hệ thống viễn thông; phối hợp xử lý sự cố hệ thống hạ tầng thông tin; quản lý vận hành thiết bị, công trình tại khu B, khu CK, thiết bị nâng chuyển."
      }
    ]
  }
];

export const CNNV_GENERAL: CnnvSection[] = [
  {
    "title": "Phạm vi & đối tượng áp dụng",
    "items": [
      "1. Phạm vi điều chỉnh",
      "Quy định này quy định phân giao cụ thể chức năng, nhiệm vụ của các đơn vị trong Công ty theo hướng rõ ràng về chức năng, mỗi công việc chỉ do một đơn vị chủ trì thực hiện, có phối hợp nhưng hạn chế sự chồng chéo, góp phần hoàn thành tốt nhiệm vụ được giao, là cơ sở để đánh giá hiệu quả hoàn thành công việc của đơn vị.",
      "2. Đối tượng áp dụng",
      "Đối tượng áp dụng của Quy định này là tất cả các đơn vị, cá nhân thuộc Công ty Thủy điện Ialy."
    ]
  },
  {
    "title": "Tài liệu viện dẫn & định nghĩa",
    "items": [
      "1. Tài liệu viện dẫn",
      "1.1. Quyết định số 218/QĐ-EVN ngày 27/5/2019 của Hội đồng thành viên Tập đoàn Điện lực Việt Nam về việc phê duyệt Quy chế tổ chức và hoạt động của Công ty Thủy điện Ialy.",
      "1.2. Quyết định số 153/QĐ-HĐTV ngày 06/6/2025 của Hội đồng thành viên Tập đoàn Điện lực Việt Nam về việc sửa đổi, bổ sung Quy chế tổ chức và hoạt động của Công ty Thủy điện Ialy.",
      "1.3. Quyết định số 630/QĐ-EVN ngày 15/5/2025 của Tổng Giám đốc Tập đoàn Điện lực Việt Nam về việc phân cấp cho Giám đốc các đơn vị trực thuộc EVN.",
      "2. Định nghĩa",
      "2.1. Thiết bị: được hiểu là toàn bộ thiết bị trong dây chuyền sản xuất tại các nhà máy, trạm biến áp.",
      "2.2. Công trình phục vụ sản xuất: là buồng phòng trong nhà máy điện, nhà trực trạm biến áp, nhà điều hành sản xuất; đập, hồ chứa, tuyến năng lượng, hệ thống đường vận hành...",
      "2.3. Công trình phục vụ quản lý: Trụ sở, văn phòng Công ty, các khu tập thể, các chốt bảo vệ.",
      "2.4. Quản lý hành chính: là quản lý sử dụng, trông coi.",
      "2.5. Quản lý vận hành: là việc tổ chức, điều hành và giám sát quá trình vận hành, sử dụng các hệ thống, thiết bị, công trình nhằm bảo đảm hoạt động an toàn, liên tục và hiệu quả theo quy định.",
      "2.6. Quản lý kỹ thuật: là việc quản lý tình trạng kỹ thuật, hồ sơ kỹ thuật, bảo trì, sửa chữa và cải tiến hệ thống, thiết bị nhằm duy trì và nâng cao chất lượng kỹ thuật."
    ]
  },
  {
    "title": "Nguyên tắc: đơn vị chủ trì / phối hợp",
    "items": [
      "Điều 1. Đối với đơn vị chủ trì",
      "1. Nghiên cứu các quy định pháp luật, Quy chế của EVN để chủ trì đề xuất, trình cấp thẩm quyền phê duyệt thành các quy trình, kế hoạch, công việc... và tổ chức thực hiện.",
      "2. Theo dõi, đôn đốc các đơn vị phối hợp thực hiện. Tổng hợp, báo cáo và đề xuất khen thưởng, kỷ luật liên quan đến lĩnh vực đơn vị chủ trì.",
      "3. Tham mưu quyết định thành lập Hội đồng/Tổ/Ban chỉ đạo thực hiện các lĩnh vực do đơn vị chủ trì.",
      "4. Chịu trách nhiệm làm việc với các đoàn thanh tra, kiểm tra lĩnh vực do đơn vị chủ trì.",
      "5. Áp dụng mọi biện pháp để thực hiện tốt nhất các chức năng, nhiệm vụ được giao. Chịu trách nhiệm chính nếu để chậm trễ, không hoàn thành, hoặc gây tổn hại đến Công ty.",
      "Điều 2. Đối với đơn vị phối hợp",
      "1. Phối hợp thực hiện các công việc được phân giao.",
      "2. Cung cấp số liệu, tham gia góp ý nội dung do đơn vị chủ trì yêu cầu.",
      "3. Tham gia Hội đồng/Ban chỉ đạo với vai trò là thành viên.",
      "4. Chịu trách nhiệm phần nội dung, công việc tham gia phối hợp với đơn vị chủ trì nếu để chậm trễ, không hoàn thành, hoặc gây tổn hại đến Công ty."
    ]
  },
  {
    "title": "Điều khoản thi hành",
    "items": [
      "Điều 13. Tổ chức thực hiện",
      "1. Phòng Hành chính và Lao động có trách nhiệm theo dõi việc thực hiện các nội dung của Quy định này.",
      "2. Trưởng các đơn vị trong phạm vi chức năng, nhiệm vụ của mình có trách nhiệm phổ biến và triển khai cho CBCNV biết để thực hiện. Trưởng các đơn vị phải chịu trách nhiệm trước Giám đốc Công ty và trước pháp luật về tính đúng đắn của công việc do đơn vị mình thực hiện.",
      "3. Trong trường hợp xảy ra các tình huống bất thường, sự cố, khẩn cấp, thiên tai, dịch họa.v.v. thì đơn vị phát hiện thực hiện các biện pháp nhằm đảm bảo an toàn cho người và thiết bị, đồng thời báo cho đơn vị chủ trì biết để thực hiện theo chức năng, nhiệm vụ được giao.",
      "4. Trong quá trình thực hiện Quy định này nếu có vướng mắc, các đơn vị kịp thời phản ánh về phòng Hành chính và Lao động để đề xuất sửa đổi, bổ sung."
    ]
  }
];
