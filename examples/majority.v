module majority(input [2:0] in, output z);
    assign z = (in[2] & in[1]) | (in[2] & in[0]) | (in[1] & in[0]);
endmodule
