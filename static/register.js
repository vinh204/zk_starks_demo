let generatedSecret = "";
let generatedSecretNum = 0;  // Lưu số trực tiếp, không cần parse sau

function generateSecret() {
  const username = document.getElementById("username").value;

  if (!username) {
    alert("Please enter username first");
    return;
  }

  // 1. Sinh secret phía client - 32 BIT
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);

  generatedSecretNum = array[0];
  generatedSecret = array[0].toString(16).padStart(8, '0');

  // 2. Hiển thị secret
  const secretInput = document.getElementById("secret");
  secretInput.style.display = "block";
  secretInput.value = generatedSecret;

  // 3. Thêm chức năng click để copy
  secretInput.onclick = async function () {
    try {
      // Sử dụng Clipboard API hiện đại
      await navigator.clipboard.writeText(generatedSecret);

      // Visual feedback
      const originalPlaceholder = this.placeholder;
      this.placeholder = "Đã copy vào clipboard!";
      this.style.borderColor = "#28a745";
      this.style.backgroundColor = "#d4edda";

      setTimeout(() => {
        this.placeholder = originalPlaceholder;
        this.style.borderColor = "";
        this.style.backgroundColor = "";
      }, 1500);
    } catch (err) {
      // Fallback cho trình duyệt cũ
      this.select();
      document.execCommand('copy');

      const originalPlaceholder = this.placeholder;
      this.placeholder = "Đã copy!";
      this.style.borderColor = "#28a745";

      setTimeout(() => {
        this.placeholder = originalPlaceholder;
        this.style.borderColor = "";
      }, 1000);
    }
  };

  // Thêm cursor pointer để người dùng biết có thể click
  secretInput.style.cursor = "pointer";

  // 3. Hiển thị confirm secret
  document.getElementById("confirmSecret").style.display = "block";

  // 4. Đổi nút Generate → Register
  const btn = document.getElementById("actionBtn");
  btn.innerText = "Register";
  btn.onclick = registerUser;
}

async function registerUser() {
  const username = document.getElementById("username").value;
  const confirmSecret = document.getElementById("confirmSecret").value;

  if (confirmSecret !== generatedSecret) {
    alert("Secret confirmation does not match!");
    return;
  }

  // ========== TÍNH CHẤT ZK-STARKS: COMMITMENT SCHEME ==========
  // Tạo commitment từ secret sử dụng STARK hash
  // Tính chất: Commitment là one-way function, không thể reverse
  // Server chỉ lưu commitment, KHÔNG lưu secret → Zero-Knowledge
  // TỐI ƯU: Dùng trực tiếp số đã lưu, không cần parse từ string
  const commitment = starkHash(generatedSecretNum);

  // ========== TÍNH CHẤT ZK-STARKS: EXECUTION TRACE ==========
  // Tạo execution trace từ secret
  // Tính chất: Trace mô phỏng computation steps để tạo proof
  const proof = generateProof(generatedSecretNum);

  // ========== GỬI PROOF ĐẾN SERVER ==========
  // Tính chất: Chỉ gửi commitment và proof, KHÔNG gửi secret
  // → Zero-Knowledge: Server không biết secret
  const res = await fetch("/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      commitment: commitment,  // Tách riêng để dễ truy vấn
      proof: {
        merkle_root: proof.merkleRoot,    // Đặt tên rõ ràng
        trace_hash: proof.trace.join("-"),
        trace_length: proof.trace.length
      }
    })
  });

  const result = await res.json();
  alert(result.message);

  // Reset form
  if (result.message.includes("successful")) {
    window.location.href = "/login";
  }
}
