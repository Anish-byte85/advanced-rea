package com.realab.mininote;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Advanced REA Lab demo app — agent le build/install/inspect garna sakne target.
 * UI purai code bata (res chhaina). Anonymous/lambda inner classes na-rakhera
 * d8 8.2 ko NPE bug bata bache ko ho: MainActivity leINTERFACE implement garchha.
 */
public class MainActivity extends Activity implements View.OnClickListener, TextWatcher {

    private static final int ID_INC = 101;
    private static final int ID_CRASH = 102;

    private int count = 0;
    private TextView countView;
    private TextView searchResult;
    private EditText input;

    private static final String[] NOTES = {
        "Team meeting 3 baje", "Buy rice and dal", "REA bridge code review",
        "Install emulator KVM", "Debug APK sign garnu"
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(48, 64, 48, 48);
        root.setBackgroundColor(Color.parseColor("#0F1420"));

        TextView title = new TextView(this);
        title.setText("Advanced REA Lab");
        title.setTextSize(26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#5EEAD4"));
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Agent le banayeko, sign gareko, ra emulator ma test garne app");
        sub.setTextSize(13);
        sub.setTextColor(Color.parseColor("#94A3B8"));
        sub.setPadding(0, 16, 0, 32);
        root.addView(sub);

        countView = new TextView(this);
        countView.setText("Count: 0");
        countView.setTextSize(20);
        countView.setTextColor(Color.WHITE);
        root.addView(countView);

        Button inc = new Button(this);
        inc.setId(ID_INC);
        inc.setText("Count badha");
        inc.setOnClickListener(this);
        root.addView(inc);

        Button crash = new Button(this);
        crash.setId(ID_CRASH);
        crash.setText("Force crash (logcat test ko lagi)");
        crash.setOnClickListener(this);
        root.addView(crash);

        TextView searchLabel = new TextView(this);
        searchLabel.setText("Instant search (REA-sikayeko feature):");
        searchLabel.setTextColor(Color.parseColor("#94A3B8"));
        searchLabel.setPadding(0, 32, 0, 12);
        root.addView(searchLabel);

        input = new EditText(this);
        input.setHint("Type garera notes filter gara…");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#64748B"));
        input.addTextChangedListener(this);
        root.addView(input);

        searchResult = new TextView(this);
        searchResult.setTextColor(Color.parseColor("#E2E8F0"));
        searchResult.setPadding(0, 16, 0, 0);
        root.addView(searchResult);

        setContentView(root);
        renderSearch("");
    }

    @Override
    public void onClick(View v) {
        if (v.getId() == ID_INC) {
            count++;
            countView.setText("Count: " + count);
        } else if (v.getId() == ID_CRASH) {
            throw new RuntimeException("REA_LAB_TEST_CRASH: intentional crash for agent detection demo");
        }
    }

    @Override
    public void beforeTextChanged(CharSequence s, int start, int count, int after) { }

    @Override
    public void onTextChanged(CharSequence s, int start, int before, int count) {
        renderSearch(s.toString());
    }

    @Override
    public void afterTextChanged(Editable s) { }

    private void renderSearch(String q) {
        StringBuilder sb = new StringBuilder();
        int matches = 0;
        for (String n : NOTES) {
            if (q.trim().length() == 0 || n.toLowerCase().contains(q.toLowerCase())) {
                sb.append("• ").append(n).append("\n");
                matches++;
            }
        }
        if (matches == 0) {
            sb.append("(kunjho match bhayena)");
        }
        searchResult.setText(sb.toString());
    }
}
