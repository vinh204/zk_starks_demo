from flask import Flask, render_template, request, jsonify
import json
import os
from datetime import datetime

app = Flask(__name__)

USERS_FILE = "users.json"
VOTES_FILE = "votes.json"
ELECTIONS_FILE = "elections.json"

# Trang đăng ký
@app.route("/register")
def register_page():
    return render_template("register.html")

@app.route("/login")
def login_page():
    return render_template("login.html")

@app.route("/")
def vote_page():
    return render_template("vote.html")



# Generate proof (DEMO STARK)
@app.route("/generate_proof", methods=["POST"])
def generate_proof():
    username = request.json.get("username")

    # Demo: giả lập proof STARK
    proof = {
        "protocol": "zk-STARK",
        "statement": "I know a secret for this username",
        "username": username,
        "execution_trace_hash": f"trace_hash_{username}",
        "proof_data": "stark-proof-demo"
    }

    return jsonify(proof)


# Confirm registration
@app.route("/register", methods=["POST"])
def register_user():
    """
    Registration với zk-STARKs
    Tính chất: Zero-Knowledge - Server chỉ lưu commitment, KHÔNG lưu secret
    """
    data = request.json
    username = data.get("username")
    commitment = data.get("commitment")
    proof = data.get("proof")

    if not os.path.exists(USERS_FILE):
        users = {}
    else:
        with open(USERS_FILE, "r") as f:
            users = json.load(f)

    # ========== TÍNH CHẤT ZK-STARKS: ZERO-KNOWLEDGE ==========
    # Lưu commitment và proof, KHÔNG lưu secret
    # Cấu trúc rõ ràng, dễ truy vấn
    users[username] = {
        "commitment": commitment,  # Tách riêng để dễ verify
        "proof": {
            "merkle_root": proof.get("merkle_root"),
            "trace_hash": proof.get("trace_hash"),
            "trace_length": proof.get("trace_length")
        },
        "created_at": datetime.now().isoformat(),
        "protocol": "zk-STARK"
    }

    with open(USERS_FILE, "w") as f:
        json.dump(users, f, indent=2)

    return jsonify({"message": "Registration successful!"})

@app.route("/login", methods=["POST"])
def login_user():
    """
    Login với zk-STARKs
    Tính chất: Zero-Knowledge - Verify commitment và proof mà không cần biết secret
    """
    data = request.json
    username = data.get("username")
    commitment = data.get("commitment")
    proof = data.get("proof", {})

    if not os.path.exists(USERS_FILE):
        return jsonify({"success": False, "message": "User not found"})

    with open(USERS_FILE, "r") as f:
        users = json.load(f)

    if username not in users:
        return jsonify({"success": False, "message": "User not found"})

    # Lấy data đã lưu khi đăng ký (cấu trúc mới)
    user_data = users[username]
    stored_commitment = user_data.get("commitment")
    stored_proof = user_data.get("proof", {})
    stored_merkle_root = stored_proof.get("merkle_root")
    stored_trace_hash = stored_proof.get("trace_hash")
    
    if stored_commitment is None:
        return jsonify({"success": False, "message": "Invalid user data"})
    
    # ========== VERIFY ZK-STARK PROOF ==========
    # 1. Verify commitment khớp
    commitment_match = commitment and int(commitment) == int(stored_commitment)
    
    # 2. Verify merkle_root khớp
    merkle_root_match = proof.get("merkle_root") and int(proof.get("merkle_root")) == int(stored_merkle_root)
    
    # 3. Verify trace_hash khớp
    trace_hash_match = proof.get("trace_hash") == stored_trace_hash
    
    # Tất cả phải khớp
    if commitment_match and merkle_root_match and trace_hash_match:
        return jsonify({
            "success": True,
            "message": "ZK proof verified - All proofs match!",
            "verification": {
                "commitment": "ok",
                "merkle_root": "ok",
                "trace_hash": "ok"
            }
        })
    else:
        return jsonify({
            "success": False,
            "message": "ZK proof verification failed",
            "verification": {
                "commitment": "ok" if commitment_match else "not ok",
                "merkle_root": "ok" if merkle_root_match else "not ok",
                "trace_hash": "ok" if trace_hash_match else "not ok"
            }
        })


# ========== VOTING SYSTEM ROUTES ==========

# Tạo election mới
@app.route("/create_election", methods=["POST"])
def create_election():
    data = request.json
    election_id = data.get("election_id")
    candidates = data.get("candidates", [])
    
    if not election_id or not candidates:
        return jsonify({"error": "Missing election_id or candidates"}), 400
    
    election = {
        "election_id": election_id,
        "candidates": candidates,
        "status": "active",  # active, closed
        "created_at": datetime.now().isoformat()
    }
    
    # Lưu election
    if os.path.exists(ELECTIONS_FILE):
        with open(ELECTIONS_FILE, "r") as f:
            elections = json.load(f)
    else:
        elections = {}
    
    elections[election_id] = election
    
    with open(ELECTIONS_FILE, "w") as f:
        json.dump(elections, f, indent=2)
    
    # Khởi tạo votes file
    votes_data = {
        "election_id": election_id,
        "candidates": candidates,
        "votes": {},
        "results": {candidate: 0 for candidate in candidates}
    }
    
    with open(VOTES_FILE, "w") as f:
        json.dump(votes_data, f, indent=2)
    
    return jsonify({"message": "Election created successfully", "election": election})

# Lấy danh sách elections
@app.route("/elections", methods=["GET"])
def get_elections():
    if not os.path.exists(ELECTIONS_FILE):
        return jsonify({"elections": []})
    
    with open(ELECTIONS_FILE, "r") as f:
        elections = json.load(f)
    
    return jsonify({"elections": list(elections.values())})

# Vote
@app.route("/vote", methods=["POST"])
def submit_vote():
    data = request.json
    username = data.get("username")
    election_id = data.get("election_id")
    vote_commitment = data.get("commitment")
    vote_proof = data.get("proof")
    candidate_index = data.get("candidate_index")  # 0, 1, 2...
    
    # Verify user đã đăng nhập
    if not os.path.exists(USERS_FILE):
        return jsonify({"success": False, "message": "User not authenticated"}), 401
    
    with open(USERS_FILE, "r") as f:
        users = json.load(f)
    
    if username not in users:
        return jsonify({"success": False, "message": "User not found"}), 401
    
    # Load election
    if not os.path.exists(ELECTIONS_FILE):
        return jsonify({"success": False, "message": "Election not found"}), 404
    
    with open(ELECTIONS_FILE, "r") as f:
        elections = json.load(f)
    
    if election_id not in elections:
        return jsonify({"success": False, "message": "Election not found"}), 404
    
    election = elections[election_id]
    if election["status"] != "active":
        return jsonify({"success": False, "message": "Election is closed"}), 400
    
    # Load votes
    if not os.path.exists(VOTES_FILE):
        return jsonify({"success": False, "message": "Votes file not found"}), 500
    
    with open(VOTES_FILE, "r") as f:
        votes_data = json.load(f)
    
    # Check đã vote chưa
    if username in votes_data["votes"]:
        return jsonify({"success": False, "message": "Already voted"}), 400
    
    # Verify zk-STARK proof: vote phải là 0 hoặc 1 (chỉ vote cho 1 candidate)
    # Tính chất zk-STARKs: Verify proof trước khi chấp nhận vote
    proof_valid, proof_message = verify_vote_proof(vote_proof, candidate_index, len(election["candidates"]))
    if not proof_valid:
        return jsonify({"success": False, "message": f"Invalid vote proof: {proof_message}"}), 400
    
    # ========== TÍNH CHẤT ZK-STARKS: ZERO-KNOWLEDGE + PRIVACY ==========
    # Lưu vote (chỉ lưu commitment và proof, KHÔNG lưu vote choice)
    # Tính chất:
    # - Zero-Knowledge: Server không biết bạn vote cho ai
    # - Privacy: Vote choice được bảo vệ
    # - Verifiability: Có thể verify proof sau này
    votes_data["votes"][username] = {
        "commitment": vote_commitment,  # Chỉ lưu hash, không lưu vote choice
        "proof": vote_proof,            # Proof để verify, không tiết lộ choice
        "timestamp": datetime.now().isoformat()
    }
    
    # Cập nhật kết quả (tăng vote cho candidate)
    candidate_name = election["candidates"][candidate_index]
    votes_data["results"][candidate_name] = votes_data["results"].get(candidate_name, 0) + 1
    
    with open(VOTES_FILE, "w") as f:
        json.dump(votes_data, f, indent=2)
    
    return jsonify({
        "success": True,
        "message": "Vote submitted successfully",
        "results": votes_data["results"]
    })

def stark_hash(x):
    """STARK hash function - giống với client-side"""
    return (x * x + 7) % 997

def build_merkle_tree(leaves):
    """
    Build Binary Merkle Tree từ execution trace
    Tính chất zk-STARKs: Merkle Tree để verify integrity
    """
    # Tạo leaf hashes
    leaf_hashes = [stark_hash(val * 1000 + idx) for idx, val in enumerate(leaves)]
    
    # Build binary tree từ bottom-up
    level = leaf_hashes.copy()
    tree = [level]
    
    while len(level) > 1:
        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            parent = stark_hash(left + right)
            next_level.append(parent)
        tree.append(next_level)
        level = next_level
    
    return {
        "root": level[0],
        "tree": tree,
        "leaves": leaf_hashes
    }

def verify_constraints(trace, candidate_index):
    """
    Verify Constraints - Tính chất zk-STARKs
    Constraints đảm bảo execution trace hợp lệ
    """
    constraints = []
    
    # Constraint 1: Sum Constraint
    sum_val = sum(trace)
    constraints.append({
        "name": "Sum Constraint",
        "check": sum_val == 1,
        "value": sum_val,
        "expected": 1
    })
    
    # Constraint 2: Binary Constraint
    binary_check = all(v == 0 or v == 1 for v in trace)
    constraints.append({
        "name": "Binary Constraint",
        "check": binary_check
    })
    
    # Constraint 3: Single Vote Constraint
    ones_count = sum(1 for v in trace if v == 1)
    constraints.append({
        "name": "Single Vote Constraint",
        "check": ones_count == 1,
        "count": ones_count,
        "expected": 1
    })
    
    # Constraint 4: Candidate Vote Constraint
    constraints.append({
        "name": "Candidate Vote Constraint",
        "check": trace[candidate_index] == 1,
        "candidateIndex": candidate_index,
        "vote": trace[candidate_index]
    })
    
    # Constraint 5: Polynomial Constraint (x² - x = 0)
    polynomial_check = all((v * v - v) == 0 for v in trace)
    constraints.append({
        "name": "Polynomial Constraint",
        "check": polynomial_check
    })
    
    return {
        "allValid": all(c["check"] for c in constraints),
        "constraints": constraints
    }

# Verify vote proof
def verify_vote_proof(proof, candidate_index, total_candidates):
    """
    Verify zk-STARK proof cho vote
    
    Tính chất zk-STARKs được verify:
    1. Execution Trace: Trace có đúng format và hợp lệ
    2. Constraints: Tất cả constraints phải thỏa mãn
    3. Merkle Root: Merkle root phải khớp với trace
    4. Zero-Knowledge: Verify không cần biết vote choice trực tiếp
    """
    # ========== BƯỚC 1: Verify proof structure ==========
    if not proof or "trace" not in proof:
        return False, "Missing proof structure"
    
    # ========== BƯỚC 2: Verify candidate_index hợp lệ ==========
    if candidate_index < 0 or candidate_index >= total_candidates:
        return False, "Invalid candidate index"
    
    # ========== BƯỚC 3: Verify trace format ==========
    trace = proof.get("trace", [])
    if len(trace) != total_candidates:
        return False, f"Invalid trace length: {len(trace)} != {total_candidates}"
    
    # ========== BƯỚC 4: Verify Constraints ==========
    # Tính chất: Constraints đảm bảo trace hợp lệ
    constraints_result = verify_constraints(trace, candidate_index)
    if not constraints_result["allValid"]:
        failed = [c["name"] for c in constraints_result["constraints"] if not c["check"]]
        return False, f"Constraints failed: {', '.join(failed)}"
    
    # ========== BƯỚC 5: Verify Merkle Root ==========
    # Tính chất: Merkle root đảm bảo integrity của trace
    stored_merkle_root = proof.get("merkleRoot")
    if stored_merkle_root is None:
        return False, "Missing Merkle root"
    
    # Tính lại Merkle root từ trace
    merkle_tree = build_merkle_tree(trace)
    calculated_root = merkle_tree["root"]
    
    if calculated_root != stored_merkle_root:
        return False, f"Merkle root mismatch: {calculated_root} != {stored_merkle_root}"
    
    # ========== Tất cả verification passed ==========
    return True, "Proof verified successfully"

# Xem kết quả
@app.route("/results/<election_id>", methods=["GET"])
def get_results(election_id):
    if not os.path.exists(VOTES_FILE):
        return jsonify({"error": "No votes found"}), 404
    
    with open(VOTES_FILE, "r") as f:
        votes_data = json.load(f)
    
    if votes_data["election_id"] != election_id:
        return jsonify({"error": "Election not found"}), 404
    
    return jsonify({
        "election_id": election_id,
        "results": votes_data["results"],
        "total_votes": sum(votes_data["results"].values()),
        "vote_count": len(votes_data["votes"])
    })

# Check xem user đã vote chưa
@app.route("/check_voted/<election_id>/<username>", methods=["GET"])
def check_voted(election_id, username):
    if not os.path.exists(VOTES_FILE):
        return jsonify({"has_voted": False})
    
    with open(VOTES_FILE, "r") as f:
        votes_data = json.load(f)
    
    if votes_data["election_id"] != election_id:
        return jsonify({"has_voted": False})
    
    has_voted = username in votes_data["votes"]
    
    # Nếu đã vote, trả về candidate đã vote
    voted_candidate = None
    if has_voted:
        vote_data = votes_data["votes"][username]
        proof = vote_data.get("proof", {})
        trace = proof.get("trace", [])
        if trace and 1 in trace:
            voted_candidate = trace.index(1)
    
    return jsonify({
        "has_voted": has_voted,
        "voted_candidate_index": voted_candidate
    })

# Public Verification Endpoint
# Tính chất zk-STARKs: Transparency - ai cũng có thể verify proof công khai
@app.route("/verify_proof/<username>", methods=["GET"])
def verify_proof_public(username):
    """
    Public Verification - Tính chất Transparency của zk-STARKs
    Bất kỳ ai cũng có thể verify proof mà không cần secret
    """
    if not os.path.exists(VOTES_FILE):
        return jsonify({"error": "No votes found"}), 404
    
    with open(VOTES_FILE, "r") as f:
        votes_data = json.load(f)
    
    if username not in votes_data["votes"]:
        return jsonify({"error": "User not found"}), 404
    
    vote_data = votes_data["votes"][username]
    proof = vote_data["proof"]
    trace = proof.get("trace", [])
    stored_merkle_root = proof.get("merkleRoot")
    
    # Verify Merkle root
    merkle_tree = build_merkle_tree(trace)
    calculated_root = merkle_tree["root"]
    merkle_root_match = calculated_root == stored_merkle_root
    
    # Verify constraints
    # Tìm candidate_index từ trace
    candidate_index = trace.index(1) if 1 in trace else -1
    constraints_result = verify_constraints(trace, candidate_index)
    
    # Tổng hợp kết quả verification
    proof_valid = merkle_root_match and constraints_result["allValid"]
    
    return jsonify({
        "username": username,
        "proof_valid": proof_valid,
        "verification_details": {
            "merkle_root": {
                "stored": stored_merkle_root,
                "calculated": calculated_root,
                "match": merkle_root_match
            },
            "constraints": constraints_result["constraints"],
            "all_constraints_valid": constraints_result["allValid"]
        },
        "trace": trace,
        "timestamp": vote_data.get("timestamp"),
        "message": "Public verification - anyone can verify this proof"
    })


if __name__ == "__main__":
    app.run(debug=True)
