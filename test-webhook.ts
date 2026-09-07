async function runTest() {
  const payload = {
    sheetName: "Bảng tính không có tiêu đề",
    sheetId: "11Eg2y8Hfts41grIW1J6KZ4-GFTuqCC1vfRJCCw4diyo",
    range: "C8",
    user: "hoaibaole2k00@gmail.com",
    changeType: "EDIT",
    details: "Sửa vùng ô C8 thành giá trị: test_value"
  };

  try {
    const res = await fetch("http://localhost:3000/api/notify-sheet-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    console.log("STATUS:", res.status);
    const data = await res.json();
    console.log("RESPONSE:", JSON.stringify(data, null, 2));
  } catch (err: any) {
    console.error("TEST ERROR:", err);
  }
}

runTest();
