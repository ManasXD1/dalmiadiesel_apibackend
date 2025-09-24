// server.js
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());

// --- DATABASE CONNECTION ---
// IMPORTANT: Use environment variables for these in production!
const pool = new Pool({
    user: 'your_db_user',
    host: 'localhost',
    database: 'diesel_scheme',
    password: 'your_db_password',
    port: 5432,
});

// --- API ENDPOINTS ---

// Endpoint 1: Verify a numeric code's status
app.get('/verify/:numeric_code', async (req, res) => {
    const { numeric_code } = req.params;
    // Format the code to be XXX-XXX for consistency
    const formattedCode = numeric_code.replace(/(\d{3})(\d{3})/, '$1-$2');
    try {
        const { rows } = await pool.query(
            `SELECT v.status, v.diesel_quota_litres, f.name AS farmer_name
             FROM Vouchers v
             JOIN Farmers f ON v.farmer_id = f.farmer_id
             WHERE v.numeric_code = $1`,
            [formattedCode]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Code not found' });
        }
        res.json(rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Endpoint 2: Redeem a valid voucher
app.post('/redeem', async (req, res) => {
    const { numeric_code, vendor_id } = req.body;
    if (!numeric_code || !vendor_id) {
        return res.status(400).json({ error: 'Numeric code and vendor ID are required' });
    }
    try {
        // Find the voucher first to check its status
        const voucherRes = await pool.query("SELECT status FROM Vouchers WHERE numeric_code = $1", [numeric_code]);
        if (voucherRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Code not found' });
        }
        if (voucherRes.rows[0].status !== 'VALID') {
            return res.status(400).json({ 
                success: false, 
                message: `Code already ${voucherRes.rows[0].status.toLowerCase()}` 
            });
        }
        // Update the voucher status to USED
        const updateRes = await pool.query(
            `UPDATE Vouchers
             SET status = 'USED', redemption_date = NOW(), redeemed_by_vendor_id = $1
             WHERE numeric_code = $2 AND status = 'VALID'`,
            [vendor_id, numeric_code]
        );
        
        if (updateRes.rowCount > 0) {
            res.json({ success: true, message: 'Voucher redeemed successfully' });
        } else {
            res.status(409).json({ success: false, message: 'Redemption failed. Voucher may have just been used.' });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// --- START THE SERVER ---
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Diesel Scheme API server running on port ${PORT}`);
});
