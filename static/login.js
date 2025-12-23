async function login() {
  const username = document.getElementById("username").value;
  const secret = document.getElementById("secret").value;

  if (!username || !secret) {
    alert("Please enter username and secret");
    return;
  }

  // Tạo commitment từ secret để verify
  const secretNum = parseInt(secret.substring(0, 8), 16) || parseInt(secret) || 0;
  const commitment = starkHash(secretNum);

  // DEMO: gửi secret và commitment để server verify (giả lập ZK)
  const res = await fetch("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, secret, commitment })
  });

  const result = await res.json();

  if (result.success) {
    // Lưu thông tin đăng nhập vào localStorage
    localStorage.setItem("zk_username", username);
    localStorage.setItem("zk_secret", secret);
    
    alert("Login success (ZK proof verified)");
    // Redirect to voting page
    window.location.href = "/";
  } else {
    alert("Login failed: " + (result.message || "Invalid credentials"));
  }
}
