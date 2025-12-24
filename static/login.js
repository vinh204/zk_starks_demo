async function login() {
  const username = document.getElementById("username").value;
  const secret = document.getElementById("secret").value;

  if (!username || !secret) {
    alert("Please enter username and secret");
    return;
  }

  // Tạo commitment từ secret để verify
  const secretNum = parseInt(secret, 16);

  if (isNaN(secretNum)) {
    alert("Invalid secret format! Please enter the 8-character hex key from registration.");
    return;
  }

  // Tạo commitment và proof giống như lúc register
  const commitment = starkHash(secretNum);
  const proof = generateProof(secretNum);

  // Gửi commitment và proof để server verify
  const res = await fetch("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      commitment: commitment,  // Tách riêng
      proof: {
        merkle_root: proof.merkleRoot,    // Đặt tên rõ ràng
        trace_hash: proof.trace.join("-"),
        trace_length: proof.trace.length
      }
    })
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
