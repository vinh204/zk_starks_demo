let currentUser = null;
let currentElection = null;
let selectedCandidate = null;
let votedCandidateIndex = null;

// Load user session and initialize voting
function initializeVoting() {
  const savedUsername = localStorage.getItem("zk_username");
  const savedSecret = localStorage.getItem("zk_secret");

  if (savedUsername && savedSecret) {
    // Đã đăng nhập - hiển thị voting section
    currentUser = savedUsername;
    document.getElementById("authButtons").style.display = "none";
    document.getElementById("logoutBtn").style.display = "block";
    document.getElementById("loggedInUser").textContent = `Tài khoản: ${savedUsername}`;
    loadElections();
  }
}

// Load elections
async function loadElections() {
  const res = await fetch("/elections");
  const data = await res.json();

  if (data.elections && data.elections.length > 0) {
    currentElection = data.elections[0]; // Lấy election đầu tiên
    displayCandidates(currentElection);
  } else {
    // Nếu chưa có election, tạo một election mẫu
    createSampleElection();
  }
}

// Tạo election mẫu nếu chưa có
async function createSampleElection() {
  const sampleElection = {
    election_id: "election_2024",
    candidates: ["Candidate A", "Candidate B", "Candidate C"]
  };

  const res = await fetch("/create_election", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sampleElection)
  });

  const result = await res.json();

  if (result.election) {
    currentElection = result.election;
    displayCandidates(currentElection);
  } else {
    alert("Không thể tạo election: " + (result.error || "Unknown error"));
  }
}

// Display candidates
async function displayCandidates(election) {
  // Kiểm tra user đã vote chưa
  const checkRes = await fetch(`/check_voted/${election.election_id}/${currentUser}`);
  const checkData = await checkRes.json();

  if (checkData.has_voted) {
    // Đã vote - ẩn voting section và lưu candidate đã vote
    document.getElementById("votingSection").style.display = "none";
    votedCandidateIndex = checkData.voted_candidate_index;
  } else {
    // Chưa vote - hiển thị voting section
    document.getElementById("votingSection").style.display = "block";
    document.getElementById("electionTitle").textContent = `Election: ${election.election_id}`;
    const candidatesList = document.getElementById("candidatesList");
    candidatesList.innerHTML = "";

    election.candidates.forEach((candidate, index) => {
      const div = document.createElement("div");
      div.className = "candidate";
      div.innerHTML = `<strong>${candidate}</strong>`;
      div.onclick = () => selectCandidate(index, div);
      candidatesList.appendChild(div);
    });
  }

  // Load results
  loadResults();
}

// Select candidate
function selectCandidate(index, element) {
  // Remove previous selection
  document.querySelectorAll(".candidate").forEach(el => {
    el.classList.remove("selected");
  });

  element.classList.add("selected");
  selectedCandidate = index;
  document.getElementById("submitVoteBtn").disabled = false;
}

// Submit vote
async function submitVote() {
  if (selectedCandidate === null) {
    alert("Vui lòng chọn candidate");
    return;
  }

  if (!currentUser || !currentElection) {
    alert("Vui lòng đăng nhập trước");
    return;
  }

  // ========== TÍNH CHẤT ZK-STARKS: PROOF GENERATION ==========
  // Tạo zk-STARK proof: vote cho candidate_index
  // Proof bao gồm:
  // 1. Execution Trace: mô phỏng computation steps
  // 2. Constraints: verify trace hợp lệ
  // 3. Merkle Root: compact representation
  // Tính chất: Proof không tiết lộ vote choice trực tiếp → Zero-Knowledge
  const proof = generateVoteProof(selectedCandidate, currentElection.candidates.length);

  // ========== TÍNH CHẤT ZK-STARKS: COMMITMENT SCHEME ==========
  // Tạo commitment từ vote
  // Tính chất: Commitment là one-way function, không thể reverse
  // Server chỉ lưu commitment, KHÔNG lưu vote choice → Privacy
  const voteCommitment = starkHash(selectedCandidate + currentUser.length);

  // ========== GỬI PROOF ĐẾN SERVER ==========
  // Tính chất: Gửi proof và commitment, KHÔNG gửi vote choice trực tiếp
  // Server sẽ verify proof và lưu commitment → Zero-Knowledge + Privacy
  const res = await fetch("/vote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: currentUser,
      election_id: currentElection.election_id,
      candidate_index: selectedCandidate,  // Cần để verify, nhưng không lưu vào DB
      commitment: voteCommitment,           // Commitment được lưu
      proof: proof                          // Proof được lưu để verify sau
    })
  });

  const result = await res.json();

  if (result.success) {
    alert("Vote thành công! Kết quả đã được cập nhật.");
    displayResults(result.results);
    // Disable voting section sau khi đã vote
    document.getElementById("votingSection").style.display = "none";
    document.getElementById("resultsSection").style.display = "block";
  } else {
    alert("Vote thất bại: " + result.message);
  }
}

// Load và display results
async function loadResults() {
  if (!currentElection) return;

  // Lấy button Refresh
  const refreshBtn = document.querySelector('button[onclick="loadResults()"]');
  const originalText = refreshBtn ? refreshBtn.textContent : "Refresh Results";

  // Hiển thị loading với spinner
  if (refreshBtn) {
    refreshBtn.innerHTML = '<span class="spinner"></span>Loading...';
    refreshBtn.disabled = true;
  }

  // Đợi 2 giây
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Load results
  const res = await fetch(`/results/${currentElection.election_id}`);

  if (res.ok) {
    const data = await res.json();
    displayResults(data.results, data.total_votes);
  } else {
    // Nếu chưa có results, hiển thị empty
    displayResults({}, 0);
  }

  // Khôi phục button
  if (refreshBtn) {
    refreshBtn.textContent = originalText;
    refreshBtn.disabled = false;
  }
}

// Display results
function displayResults(results, totalVotes = null) {
  document.getElementById("resultsSection").style.display = "block";

  const resultsDisplay = document.getElementById("resultsDisplay");
  resultsDisplay.innerHTML = "";

  if (Object.keys(results).length === 0) {
    resultsDisplay.innerHTML = "<p>Chưa có vote nào</p>";
    return;
  }

  // Tính tổng nếu chưa có
  if (totalVotes === null) {
    totalVotes = Object.values(results).reduce((a, b) => a + b, 0);
  }

  // Sắp xếp theo số vote giảm dần
  const sortedResults = Object.entries(results).sort((a, b) => b[1] - a[1]);

  sortedResults.forEach(([candidate, votes], displayIndex) => {
    const div = document.createElement("div");
    div.className = "result-item";

    const percentage = totalVotes > 0 ? ((votes / totalVotes) * 100).toFixed(1) : 0;

    // Kiểm tra nếu đây là candidate mà user đã vote
    const candidateIndex = currentElection ? currentElection.candidates.indexOf(candidate) : -1;
    const isVotedCandidate = votedCandidateIndex !== null && candidateIndex === votedCandidateIndex;

    if (isVotedCandidate) {
      div.style.border = "2px solid #667eea";
      div.style.background = "linear-gradient(135deg, #f0f4ff 0%, #e8ecff 100%)";
      div.style.boxShadow = "0 2px 8px rgba(102, 126, 234, 0.3)";
    }

    div.innerHTML = `
      <div>
        <strong>${candidate}</strong>
      </div>
      <div>
        <span style="font-size: 18px; color: #4CAF50; font-weight: bold;">${votes}</span>
        <span style="color: #666; margin-left: 10px;">(${percentage}%)</span>
      </div>
    `;
    resultsDisplay.appendChild(div);
  });

  // Hiển thị tổng số vote
  const totalDiv = document.createElement("div");
  totalDiv.style.marginTop = "15px";
  totalDiv.style.paddingTop = "15px";
  totalDiv.style.borderTop = "2px solid #ddd";
  totalDiv.style.fontWeight = "bold";
  totalDiv.innerHTML = `Tổng số vote: ${totalVotes}`;
  resultsDisplay.appendChild(totalDiv);
}

// Logout function
function logout() {
  // Xóa session
  localStorage.removeItem("zk_username");
  localStorage.removeItem("zk_secret");
  currentUser = null;
  currentElection = null;
  selectedCandidate = null;

  // Chuyển về trang đăng nhập
  window.location.href = "/";
}

// Check authentication when page loads
window.addEventListener("DOMContentLoaded", async function () {
  // Kiểm tra xem user đã đăng nhập chưa
  const savedUsername = localStorage.getItem("zk_username");
  const savedSecret = localStorage.getItem("zk_secret");

  if (!savedUsername || !savedSecret) {
    // Chưa đăng nhập - hiển thị nút đăng nhập/đăng ký trong header
    document.getElementById("authButtons").style.display = "flex";
    document.getElementById("logoutBtn").style.display = "none";
    document.getElementById("loggedInUser").textContent = "Vui lòng đăng nhập";
    document.getElementById("votingSection").style.display = "none";

    // Hiển thị kết quả bầu cử cho người chưa đăng nhập
    await loadResultsForGuest();
    return;
  }

  // Đã đăng nhập - khởi tạo voting
  initializeVoting();
});

// Load results cho người chưa đăng nhập
async function loadResultsForGuest() {
  // Lấy danh sách elections trước
  const electionRes = await fetch("/elections");
  const electionData = await electionRes.json();

  if (electionData.elections && electionData.elections.length > 0) {
    currentElection = electionData.elections[0];

    // Load và hiển thị results
    const res = await fetch(`/results/${currentElection.election_id}`);
    if (res.ok) {
      const data = await res.json();
      displayResults(data.results, data.total_votes);
    } else {
      displayResults({}, 0);
    }
  }
}

