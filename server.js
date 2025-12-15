// server.js
const express = require('express');
const path = require('path');
const pool = require('./db');
const { generatePDF } = require('./pdf_utils');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json()); // Add JSON body parser for potential API endpoints
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// helper: format timestamp to 'YYYY-MM-DD HH:MM:SS'
function fmt(ts) {
  if (!ts) return '';
  try {
    return ts.toISOString().replace('T', ' ').slice(0, 19);
  } catch (e) {
    return String(ts);
  }
}

// Input validation helper
function validateBatchId(batch_id) {
  if (!batch_id) return null;
  // Allow only alphanumeric, dash, and underscore
  if (!/^[a-zA-Z0-9_-]+$/.test(batch_id)) {
    return null;
  }
  return batch_id;
}

/**
 * MAIN PAGE
 * - dropdown of batches
 * - show batches table (Date_start, Batch, Date_stop, CurrentRecipe, CurrentUser)
 * - buttons below dropdown linking to report pages with ?batch_id=
 */
app.get('/', async (req, res) => {
  try {
    const selected = validateBatchId(req.query.batch_id) || '';
    // load all batches for dropdown and table
    const batchesResult = await pool.query(
      `SELECT batch_id, batch_name, start_time, end_time, current_recipe, current_user_name
       FROM batches
       ORDER BY start_time DESC`
    );

    // When selected show nothing extra here; individual pages query their own data
    res.render('index', {
      batches: batchesResult.rows,
      selectedBatch: selected,
      fmt
    });
  } catch (err) {
    console.error('GET / error', err);
    res.status(500).send('Server error');
  }
});

/**
 * BATCH REPORT
 * Show batch_data rows for the selected batch
 */
app.get('/batch-report', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    let rows = [];
    let batchMeta = null;

    if (batch_id) {
      const batchQ = await pool.query(
        `SELECT batch_id, batch_name, start_time, end_time, current_recipe, current_user_name
         FROM batches WHERE batch_id = $1`,
        [batch_id]
      );
      batchMeta = batchQ.rows[0] || null;

      rows = (await pool.query(
        `SELECT data_id, data_timestamp, parameter_name, parameter_value
         FROM batch_data
         WHERE batch_id = $1
         ORDER BY data_timestamp`,
        [batch_id]
      )).rows;
    }

    res.render('batch_report', { batch_id, batchMeta, rows, fmt });
  } catch (err) {
    console.error('GET /batch-report error', err);
    res.status(500).send('Server error');
  }
});


app.get('/print/batch-report', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    if (!batch_id) return res.status(400).send("No batch selected or invalid batch ID");

    const rows = (await pool.query(
      `SELECT data_id, data_timestamp, parameter_name, parameter_value
       FROM batch_data WHERE batch_id=$1 ORDER BY data_timestamp`,
      [batch_id]
    )).rows;

    const tableData = {
      title: `Batch Report`,
      headers: ["ID", "Timestamp", "Parameter", "Value"],
      rows: rows.map(r => [
        r.data_id,
        fmt(r.data_timestamp),
        r.parameter_name,
        r.parameter_value
      ])
    };

    return generatePDF(res, "Batch Report", tableData);

  } catch (err) {
    console.error(err);
    res.status(500).send("PDF Error");
  }
});




/**
 * AUDIT TRAIL
 */
app.get('/audit-trail', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    let rows = [];
    let batchMeta = null;

    if (batch_id) {
      const batchQ = await pool.query(
        `SELECT batch_id, batch_name, start_time, end_time, current_recipe, current_user_name
         FROM batches WHERE batch_id = $1`,
        [batch_id]
      );
      batchMeta = batchQ.rows[0] || null;

      rows = (await pool.query(
        `SELECT audit_id, batch_id, event_time, event_description, old_value, new_value, user_name
         FROM audit_trail
         WHERE batch_id = $1
         ORDER BY event_time`,
        [batch_id]
      )).rows;
    }

    res.render('audit_trail', { batch_id, batchMeta, rows, fmt });
  } catch (err) {
    console.error('GET /audit-trail error', err);
    res.status(500).send('Server error');
  }
});

app.get('/print/audit-trail', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    if (!batch_id) return res.status(400).send("No batch selected or invalid batch ID");

    const rows = (await pool.query(
      `SELECT event_time, event_description, old_value, new_value, user_name
       FROM audit_trail WHERE batch_id=$1 ORDER BY event_time`,
      [batch_id]
    )).rows;

    const tableData = {
      title: "Audit Trail Report",
      headers: ["Time", "Description", "Old", "New", "User"],
      rows: rows.map(r => [
        fmt(r.event_time),
        r.event_description,
        r.old_value,
        r.new_value,
        r.user_name
      ])
    };

    return generatePDF(res, "Audit Trail", tableData);

  } catch (err) {
    console.error(err);
    res.status(500).send("PDF Error");
  }
});



/**
 * ALARM REPORT
 */
app.get('/alarm-report', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    let rows = [];
    let batchMeta = null;

    if (batch_id) {
      const batchQ = await pool.query(
        `SELECT batch_id, batch_name, start_time, end_time, current_recipe, current_user_name
         FROM batches WHERE batch_id = $1`,
        [batch_id]
      );
      batchMeta = batchQ.rows[0] || null;
      rows = (await pool.query(
        `SELECT alarm_id, batch_id, alarm_time, normal_time, acknowledge_time, alarm_message, alarm_user
         FROM alarm_report
         WHERE batch_id = $1
         ORDER BY alarm_time`,
        [batch_id]
      )).rows;
    }

    res.render('alarm_report', { batch_id, batchMeta, rows, fmt });
  } catch (err) {
    console.error('GET /alarm-report error', err);
    res.status(500).send('Server error');
  }
});
app.get('/print/alarm-report', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    if (!batch_id) return res.status(400).send("No batch selected or invalid batch ID");

    const rows = (await pool.query(
      `SELECT alarm_time, normal_time, acknowledge_time, alarm_message, alarm_user
       FROM alarm_report WHERE batch_id=$1 ORDER BY alarm_time`,
      [batch_id]
    )).rows;

    const tableData = {
      title: "Alarm Report",
      headers: ["Alarm Time", "Normal", "Ack", "Message", "User"],
      rows: rows.map(r => [
        fmt(r.alarm_time),
        fmt(r.normal_time),
        fmt(r.acknowledge_time),
        r.alarm_message,
        r.alarm_user
      ])
    };

    return generatePDF(res, "Alarm Report", tableData);

  } catch (err) {
    console.error(err);
    res.status(500).send("PDF Error");
  }
});

/**
 * ALARM ANALYSIS
 */
app.get('/alarm-analysis', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    let rows = [];
    let batchMeta = null;

    if (batch_id) {
      const batchQ = await pool.query(
        `SELECT batch_id, batch_name, start_time, end_time, current_recipe, current_user_name
         FROM batches WHERE batch_id = $1`,
        [batch_id]
      );
      batchMeta = batchQ.rows[0] || null;

      rows = (await pool.query(
        `SELECT analysis_id, batch_id, analysis_date, runtime_hours, runtime_minutes, runtime_seconds,
                stoptime_hours, stoptime_minutes, stoptime_seconds, warning_count
         FROM alarm_analysis
         WHERE batch_id = $1
         ORDER BY analysis_date`,
        [batch_id]
      )).rows;
    }

    res.render('alarm_analysis', { batch_id, batchMeta, rows, fmt });
  } catch (err) {
    console.error('GET /alarm-analysis error', err);
    res.status(500).send('Server error');
  }
});

app.get('/print/alarm-analysis', async (req, res) => {
  try {
    const batch_id = validateBatchId(req.query.batch_id);
    if (!batch_id) return res.status(400).send("No batch selected or invalid batch ID");

    const rows = (await pool.query(
      `SELECT analysis_date, runtime_hours, runtime_minutes, runtime_seconds, 
              stoptime_hours, stoptime_minutes, stoptime_seconds, warning_count
       FROM alarm_analysis WHERE batch_id=$1 ORDER BY analysis_date`,
      [batch_id]
    )).rows;

    const tableData = {
      title: "Alarm Analysis Report",
      headers: ["Date", "Run (h)", "Run (m)", "Run (s)", "Stop (h)", "Stop (m)", "Stop (s)", "Warnings"],
      rows: rows.map(r => [
        fmt(r.analysis_date),
        r.runtime_hours,
        r.runtime_minutes,
        r.runtime_seconds,
        r.stoptime_hours,
        r.stoptime_minutes,
        r.stoptime_seconds,
        r.warning_count
      ])
    };

    return generatePDF(res, "Alarm Analysis", tableData);

  } catch (err) {
    console.error(err);
    res.status(500).send("PDF Error");
  }
});


const PORT = process.env.PORT || 3000;

// Export server for Electron integration
let server;

function startServer() {
  return new Promise((resolve, reject) => {
    if (server) {
      resolve(server);
      return;
    }
    
    server = app.listen(PORT, (err) => {
      if (err) {
        reject(err);
        return;
      }
      console.log(`Server running: http://localhost:${PORT}`);
      resolve(server);
    });
    
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Please close the other application or change the PORT in .env`);
      }
      reject(err);
    });
  });
}

function stopServer() {
  return new Promise((resolve) => {
    if (server) {
      server.close(() => {
        console.log('Server stopped');
        server = null;
        resolve();
      });
    } else {
      resolve();
    }
  });
}

// If running standalone (not from Electron), start immediately
if (require.main === module) {
  startServer();
}

module.exports = { app, startServer, stopServer, PORT };
