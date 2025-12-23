let generatedSecret = "";

function generateSecret() {
  const username = document.getElementById("username").value;

  if (!username) {
    alert("Please enter username first");
    return;
  }

  // 1. Sinh secret phía client
  const array = new Uint32Array(4);
  crypto.getRandomValues(array);

  generatedSecret = Array.from(array)
    .map(x => x.toString(16))
    .join("");

  // 2. Hiển thị secret
  const secretInput = document.getElementById("secret");
  secretInput.style.display = "block";
  secretInput.value = generatedSecret;
  
  // 3. Thêm chức năng click để copy
  secretInput.onclick = async function() {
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
  const secretNum = parseInt(generatedSecret.substring(0, 8), 16) || 123;
  const commitment = starkHash(secretNum);
  
  // ========== TÍNH CHẤT ZK-STARKS: EXECUTION TRACE ==========
  // Tạo execution trace từ secret
  // Tính chất: Trace mô phỏng computation steps để tạo proof
  const proof = generateProof(secretNum);

  // ========== GỬI PROOF ĐẾN SERVER ==========
  // Tính chất: Chỉ gửi commitment và proof, KHÔNG gửi secret
  // → Zero-Knowledge: Server không biết secret
  const res = await fetch("/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 
      username, 
      proof: {
        commitment: commitment,  // Chỉ gửi hash, không gửi secret
        zk_proof: proof.commitment,
        trace_hash: proof.trace.join("-")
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
